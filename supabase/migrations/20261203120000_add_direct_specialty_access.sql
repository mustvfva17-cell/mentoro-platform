-- Direct specialty access: let an administrator approve a trainee for one specialty
-- without a mentor, an offering or a training slot.
--
-- Shape of the change:
--   * training_enrollments gains kind = MENTORED | DIRECT. A DIRECT enrollment is
--     created by an administrator when they approve a trainee's specialty request.
--     It owns exactly one logbook instance, exactly like a mentored enrollment, so
--     every existing ownership predicate (can_access_enrollment, can_access_instance,
--     owns_instance), RLS policy, revision-checked save and the trainee lifecycle
--     monitor keep working without modification. A DIRECT enrollment has no mentor,
--     so no mentor can reach it.
--   * public.trainee_specialty_access records the request and the decision.
--   * public.logbook_runtimes becomes the catalogue of HTML runtime paths that may be
--     opened. It is seeded from the template versions that already exist, so the
--     catalogue starts equal to today's allowlist.
--
-- Nothing here publishes a template or opens a specialty to trainees by itself.

-- ---------------------------------------------------------------------------
-- 1. Enrollment kind
-- ---------------------------------------------------------------------------

ALTER TABLE public.training_enrollments
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'MENTORED';

ALTER TABLE public.training_enrollments
  DROP CONSTRAINT IF EXISTS training_enrollments_kind_check;
ALTER TABLE public.training_enrollments
  ADD CONSTRAINT training_enrollments_kind_check
  CHECK (kind IN ('MENTORED', 'DIRECT'));

-- A DIRECT enrollment has no application, mentor, offering or slot, and no scheduled
-- window. The columns stay NOT NULL for mentored training and are relaxed only here.
ALTER TABLE public.training_enrollments
  ALTER COLUMN source_application_id DROP NOT NULL,
  ALTER COLUMN mentor_profile_id DROP NOT NULL,
  ALTER COLUMN offering_id DROP NOT NULL,
  ALTER COLUMN slot_id DROP NOT NULL,
  ALTER COLUMN starts_at DROP NOT NULL,
  ALTER COLUMN ends_at DROP NOT NULL;

ALTER TABLE public.training_enrollments
  DROP CONSTRAINT IF EXISTS training_enrollments_kind_requires_mentored_fields;
ALTER TABLE public.training_enrollments
  ADD CONSTRAINT training_enrollments_kind_requires_mentored_fields
  CHECK (
    (kind = 'MENTORED'
      AND source_application_id IS NOT NULL
      AND mentor_profile_id IS NOT NULL
      AND offering_id IS NOT NULL
      AND slot_id IS NOT NULL
      AND starts_at IS NOT NULL
      AND ends_at IS NOT NULL)
    OR
    (kind = 'DIRECT'
      AND source_application_id IS NULL
      AND mentor_profile_id IS NULL
      AND offering_id IS NULL
      AND slot_id IS NULL
      AND starts_at IS NOT NULL)
  );

COMMENT ON COLUMN public.training_enrollments.kind IS
  'MENTORED: created from a mentor-approved application and a training slot. DIRECT: created by an administrator approving a specialty access request; owns one logbook instance and has no mentor.';

-- ---------------------------------------------------------------------------
-- 2. HTML runtime catalogue
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.logbook_runtimes (
  html_path text PRIMARY KEY,
  specialty_id uuid REFERENCES public.specialties(id) ON DELETE RESTRICT,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.logbook_runtimes IS
  'The HTML runtime paths the platform will open. Seed this table when a specialty logbook is added; the browser never chooses a path that is absent here.';

-- Seed from every template version that already declares an HTML runtime, so the
-- catalogue starts equal to what is live today. Idempotent.
INSERT INTO public.logbook_runtimes (html_path, specialty_id, is_enabled)
SELECT DISTINCT ON (tv.template_definition ->> 'html_path')
       tv.template_definition ->> 'html_path',
       t.specialty_id,
       true
FROM public.logbook_template_versions tv
JOIN public.logbook_templates t ON t.id = tv.template_id
WHERE tv.template_definition ->> 'renderer' = 'HTML'
  AND coalesce(tv.template_definition ->> 'html_path', '') <> ''
ORDER BY tv.template_definition ->> 'html_path', tv.created_at DESC
ON CONFLICT (html_path) DO NOTHING;

ALTER TABLE public.logbook_runtimes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS logbook_runtimes_read_authenticated ON public.logbook_runtimes;
CREATE POLICY logbook_runtimes_read_authenticated
ON public.logbook_runtimes FOR SELECT TO authenticated
USING (true);

REVOKE ALL ON TABLE public.logbook_runtimes FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.logbook_runtimes TO authenticated;

CREATE OR REPLACE FUNCTION app_private.is_registered_html_runtime(p_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.logbook_runtimes r
    WHERE r.html_path = p_path AND r.is_enabled = true
  );
$$;
REVOKE ALL ON FUNCTION app_private.is_registered_html_runtime(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.is_registered_html_runtime(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Specialty access requests
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.trainee_specialty_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainee_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'REQUESTED'
    CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'REVOKED')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  request_note text,
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text,
  enrollment_id uuid REFERENCES public.training_enrollments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'REQUESTED' AND decided_by IS NULL AND decided_at IS NULL)
    OR (status IN ('APPROVED', 'REJECTED', 'REVOKED') AND decided_by IS NOT NULL AND decided_at IS NOT NULL)
  ),
  CHECK (status <> 'APPROVED' OR enrollment_id IS NOT NULL)
);

-- One live request or grant per trainee and specialty.
CREATE UNIQUE INDEX IF NOT EXISTS trainee_specialty_access_one_live_per_specialty
  ON public.trainee_specialty_access (trainee_profile_id, specialty_id)
  WHERE status IN ('REQUESTED', 'APPROVED');

CREATE INDEX IF NOT EXISTS trainee_specialty_access_queue_idx
  ON public.trainee_specialty_access (status, requested_at);

ALTER TABLE public.trainee_specialty_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS trainee_specialty_access_read_in_scope ON public.trainee_specialty_access;
CREATE POLICY trainee_specialty_access_read_in_scope
ON public.trainee_specialty_access FOR SELECT TO authenticated
USING (
  trainee_profile_id = auth.uid()
  OR app_private.is_platform_admin()
);

REVOKE ALL ON TABLE public.trainee_specialty_access FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.trainee_specialty_access TO authenticated;

DROP TRIGGER IF EXISTS trainee_specialty_access_set_updated_at ON public.trainee_specialty_access;
CREATE TRIGGER trainee_specialty_access_set_updated_at
BEFORE UPDATE ON public.trainee_specialty_access
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Trainee requests access to a specialty
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.request_specialty_access(
  p_specialty_id uuid,
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_existing public.trainee_specialty_access%ROWTYPE;
  v_access_id uuid;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated trainee access is required' USING ERRCODE = '42501';
  END IF;
  IF p_specialty_id IS NULL THEN
    RAISE EXCEPTION 'Choose a specialty' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(v_note, '')) > 500 THEN
    RAISE EXCEPTION 'A request note must be 500 characters or fewer' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.profile_roles r ON r.user_id = p.id
    WHERE p.id = v_actor_id
      AND p.account_status <> 'SUSPENDED'
      AND r.role = 'TRAINEE'
      AND r.revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Only an active trainee can request specialty access' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.specialties s
    WHERE s.id = p_specialty_id AND s.is_active = true
  ) THEN
    RAISE EXCEPTION 'This specialty is not available' USING ERRCODE = '55000';
  END IF;

  SELECT * INTO v_existing
  FROM public.trainee_specialty_access a
  WHERE a.trainee_profile_id = v_actor_id
    AND a.specialty_id = p_specialty_id
    AND a.status IN ('REQUESTED', 'APPROVED')
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.status = 'APPROVED' THEN
      RAISE EXCEPTION 'You already have access to this specialty' USING ERRCODE = '23505';
    END IF;
    RETURN v_existing.id;
  END IF;

  INSERT INTO public.trainee_specialty_access (trainee_profile_id, specialty_id, status, request_note)
  VALUES (v_actor_id, p_specialty_id, 'REQUESTED', v_note)
  RETURNING id INTO v_access_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, reason, metadata)
  VALUES (
    v_actor_id, 'SPECIALTY_ACCESS_REQUESTED', 'TRAINEE_SPECIALTY_ACCESS', v_access_id, 'SUCCESS', v_note,
    jsonb_build_object('specialty_id', p_specialty_id)
  );

  RETURN v_access_id;
END;
$$;
REVOKE ALL ON FUNCTION app_private.request_specialty_access(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.request_specialty_access(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_specialty_access(
  p_specialty_id uuid,
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.request_specialty_access(p_specialty_id, p_note);
$$;
REVOKE ALL ON FUNCTION public.request_specialty_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_specialty_access(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Administrator decision: approve (creates enrollment + logbook) or reject
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_decide_specialty_access(
  p_access_id uuid,
  p_decision text,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_decision text := upper(trim(coalesce(p_decision, '')));
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_access public.trainee_specialty_access%ROWTYPE;
  v_specialty public.specialties%ROWTYPE;
  v_version_id uuid;
  v_html_path text;
  v_enrollment_id uuid;
  v_instance_id uuid;
  v_existing_entity_id uuid;
BEGIN
  IF v_actor_id IS NULL OR NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform admin session required' USING ERRCODE = '42501';
  END IF;
  IF p_access_id IS NULL OR v_decision NOT IN ('APPROVE', 'REJECT') THEN
    RAISE EXCEPTION 'Choose a request and a valid decision' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(v_note, '')) > 1000 THEN
    RAISE EXCEPTION 'A decision note must be 1000 characters or fewer' USING ERRCODE = '22023';
  END IF;

  IF p_request_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
    SELECT al.entity_id INTO v_existing_entity_id
    FROM public.audit_logs al
    WHERE al.action = 'SPECIALTY_ACCESS_APPROVED'
      AND al.request_id = p_request_id::text;
    IF FOUND THEN
      RETURN jsonb_build_object('enrollment_id', v_existing_entity_id, 'replayed', true);
    END IF;
  END IF;

  SELECT * INTO v_access
  FROM public.trainee_specialty_access a
  WHERE a.id = p_access_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access request not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_access.status <> 'REQUESTED' THEN
    RAISE EXCEPTION 'This request has already been decided' USING ERRCODE = '55000';
  END IF;

  IF v_decision = 'REJECT' THEN
    UPDATE public.trainee_specialty_access
    SET status = 'REJECTED', decided_by = v_actor_id, decided_at = clock_timestamp(), decision_note = v_note
    WHERE id = v_access.id;

    INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, reason, metadata, request_id)
    VALUES (
      v_actor_id, 'SPECIALTY_ACCESS_REJECTED', 'TRAINEE_SPECIALTY_ACCESS', v_access.id, 'SUCCESS', v_note,
      jsonb_build_object('specialty_id', v_access.specialty_id), p_request_id::text
    );
    RETURN jsonb_build_object('access_id', v_access.id, 'status', 'REJECTED');
  END IF;

  SELECT * INTO v_specialty FROM public.specialties s
  WHERE s.id = v_access.specialty_id AND s.is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This specialty is no longer available' USING ERRCODE = '55000';
  END IF;

  -- The specialty must already have a published, assignable HTML logbook. Publication
  -- stays a separate, reviewed decision; approval never publishes a draft by itself.
  SELECT tv.id, tv.template_definition ->> 'html_path'
    INTO v_version_id, v_html_path
  FROM public.logbook_template_versions tv
  JOIN public.logbook_templates t ON t.id = tv.template_id
  WHERE t.specialty_id = v_access.specialty_id
    AND t.is_active = true
    AND tv.status = 'PUBLISHED'
    AND tv.is_assignable = true
    AND tv.template_definition ->> 'renderer' = 'HTML'
  ORDER BY tv.version_number DESC
  LIMIT 1;

  IF v_version_id IS NULL THEN
    RAISE EXCEPTION 'This specialty has no published logbook yet. Publish its template version before approving trainees.'
      USING ERRCODE = '55000';
  END IF;

  IF NOT app_private.is_registered_html_runtime(v_html_path) THEN
    RAISE EXCEPTION 'The published logbook runtime % is not registered', coalesce(v_html_path, '(none)')
      USING ERRCODE = '55000';
  END IF;

  -- One transaction: enrollment, instance, decision and audit either all land or none do.
  INSERT INTO public.training_enrollments (
    source_application_id, trainee_profile_id, mentor_profile_id, specialty_id,
    offering_id, slot_id, template_version_id, starts_at, ends_at, status, confirmed_by, kind
  ) VALUES (
    NULL, v_access.trainee_profile_id, NULL, v_access.specialty_id,
    NULL, NULL, v_version_id, clock_timestamp(), NULL, 'ACTIVE', v_actor_id, 'DIRECT'
  )
  RETURNING id INTO v_enrollment_id;

  INSERT INTO public.logbook_instances (enrollment_id, template_version_id, status)
  VALUES (v_enrollment_id, v_version_id, 'ACTIVE')
  RETURNING id INTO v_instance_id;

  UPDATE public.trainee_specialty_access
  SET status = 'APPROVED', decided_by = v_actor_id, decided_at = clock_timestamp(),
      decision_note = v_note, enrollment_id = v_enrollment_id
  WHERE id = v_access.id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, reason, metadata, request_id)
  VALUES (
    v_actor_id, 'SPECIALTY_ACCESS_APPROVED', 'TRAINING_ENROLLMENT', v_enrollment_id, 'SUCCESS', v_note,
    jsonb_build_object(
      'access_id', v_access.id,
      'trainee_profile_id', v_access.trainee_profile_id,
      'specialty_id', v_access.specialty_id,
      'template_version_id', v_version_id,
      'logbook_instance_id', v_instance_id,
      'kind', 'DIRECT'
    ),
    p_request_id::text
  );

  RETURN jsonb_build_object(
    'access_id', v_access.id,
    'enrollment_id', v_enrollment_id,
    'logbook_instance_id', v_instance_id,
    'status', 'APPROVED'
  );
END;
$$;
REVOKE ALL ON FUNCTION app_private.admin_decide_specialty_access(uuid, text, text, uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_decide_specialty_access(uuid, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_decide_specialty_access(
  p_access_id uuid,
  p_decision text,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.admin_decide_specialty_access(p_access_id, p_decision, p_note, p_request_id);
$$;
REVOKE ALL ON FUNCTION public.admin_decide_specialty_access(uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_decide_specialty_access(uuid, text, text, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Administrator revokes access
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_revoke_specialty_access(
  p_access_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_access public.trainee_specialty_access%ROWTYPE;
  v_instance_id uuid;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF v_actor_id IS NULL OR NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform admin session required' USING ERRCODE = '42501';
  END IF;
  IF p_access_id IS NULL THEN
    RAISE EXCEPTION 'Choose an access grant to revoke' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(v_reason, '')) > 1000 THEN
    RAISE EXCEPTION 'A revocation reason must be 1000 characters or fewer' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_access
  FROM public.trainee_specialty_access a
  WHERE a.id = p_access_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access grant not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_access.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'Only an approved grant can be revoked' USING ERRCODE = '55000';
  END IF;

  UPDATE public.training_enrollments
  SET status = 'CANCELLED', cancelled_at = v_now
  WHERE id = v_access.enrollment_id AND status IN ('CONFIRMED', 'ACTIVE');

  UPDATE public.logbook_instances
  SET status = 'ARCHIVED', archived_at = v_now
  WHERE enrollment_id = v_access.enrollment_id AND status = 'ACTIVE'
  RETURNING id INTO v_instance_id;

  UPDATE public.trainee_specialty_access
  SET status = 'REVOKED', decided_by = v_actor_id, decided_at = v_now, decision_note = v_reason
  WHERE id = v_access.id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, reason, metadata)
  VALUES (
    v_actor_id, 'SPECIALTY_ACCESS_REVOKED', 'TRAINEE_SPECIALTY_ACCESS', v_access.id, 'SUCCESS', v_reason,
    jsonb_build_object(
      'enrollment_id', v_access.enrollment_id,
      'logbook_instance_id', v_instance_id,
      'specialty_id', v_access.specialty_id,
      'trainee_profile_id', v_access.trainee_profile_id
    )
  );

  RETURN jsonb_build_object('access_id', v_access.id, 'status', 'REVOKED', 'logbook_instance_id', v_instance_id);
END;
$$;
REVOKE ALL ON FUNCTION app_private.admin_revoke_specialty_access(uuid, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_revoke_specialty_access(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_revoke_specialty_access(
  p_access_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.admin_revoke_specialty_access(p_access_id, p_reason);
$$;
REVOKE ALL ON FUNCTION public.admin_revoke_specialty_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_specialty_access(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Home-screen summary without opening the logbook
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.get_my_logbook_summary(p_instance_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_row public.logbook_instances%ROWTYPE;
  v_enrollment public.training_enrollments%ROWTYPE;
  v_state jsonb;
  v_revision bigint;
  v_updated_at timestamptz;
  v_done integer := 0;
BEGIN
  IF v_actor_id IS NULL OR p_instance_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated logbook access is required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.logbook_instances i WHERE i.id = p_instance_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Logbook instance not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_enrollment FROM public.training_enrollments e WHERE e.id = v_row.enrollment_id;
  IF NOT FOUND OR v_enrollment.trainee_profile_id <> v_actor_id THEN
    RAISE EXCEPTION 'This logbook does not belong to you' USING ERRCODE = '42501';
  END IF;

  SELECT s.state, s.revision, s.updated_at INTO v_state, v_revision, v_updated_at
  FROM public.logbook_html_states s WHERE s.instance_id = p_instance_id;

  IF v_state ? 'roadmap' AND jsonb_typeof(v_state -> 'roadmap') = 'object' THEN
    SELECT count(*) INTO v_done
    FROM jsonb_each(v_state -> 'roadmap') AS kv
    WHERE kv.value = '"done"'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'instance_id', p_instance_id,
    'enrollment_id', v_row.enrollment_id,
    'status', v_row.status,
    'revision', coalesce(v_revision, 0),
    'updated_at', v_updated_at,
    'sessions', coalesce(jsonb_array_length(v_state -> 'sessions'), 0),
    'cases', coalesce(jsonb_array_length(v_state -> 'cases'), 0),
    'procedures', coalesce(jsonb_array_length(v_state -> 'procedures'), 0),
    'roadmap_done', v_done
  );
END;
$$;
REVOKE ALL ON FUNCTION app_private.get_my_logbook_summary(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.get_my_logbook_summary(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_logbook_summary(p_instance_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.get_my_logbook_summary(p_instance_id);
$$;
REVOKE ALL ON FUNCTION public.get_my_logbook_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_logbook_summary(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8. An administrator opens one specialty to trainees (publishes its draft runtime)
-- ---------------------------------------------------------------------------
-- Publication stays an explicit, audited decision. This never runs automatically and
-- never opens every specialty at once.

CREATE OR REPLACE FUNCTION app_private.admin_open_specialty_to_trainees(
  p_specialty_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_version public.logbook_template_versions%ROWTYPE;
  v_html_path text;
BEGIN
  IF v_actor_id IS NULL OR NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform admin session required' USING ERRCODE = '42501';
  END IF;
  IF p_specialty_id IS NULL THEN
    RAISE EXCEPTION 'Choose a specialty' USING ERRCODE = '22023';
  END IF;

  SELECT tv.* INTO v_version
  FROM public.logbook_template_versions tv
  JOIN public.logbook_templates t ON t.id = tv.template_id
  WHERE t.specialty_id = p_specialty_id
    AND tv.template_definition ->> 'renderer' = 'HTML'
  ORDER BY tv.version_number DESC
  LIMIT 1
  FOR UPDATE OF tv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This specialty has no HTML logbook template' USING ERRCODE = '55000';
  END IF;

  v_html_path := v_version.template_definition ->> 'html_path';
  IF NOT app_private.is_registered_html_runtime(v_html_path) THEN
    RAISE EXCEPTION 'The logbook runtime % is not registered', coalesce(v_html_path, '(none)')
      USING ERRCODE = '55000';
  END IF;

  IF v_version.status <> 'PUBLISHED' OR NOT v_version.is_assignable THEN
    UPDATE public.logbook_template_versions
    SET status = 'PUBLISHED', is_assignable = true,
        published_at = clock_timestamp(), published_by = v_actor_id
    WHERE id = v_version.id;
  END IF;

  -- Opening a specialty also makes its template discoverable.
  UPDATE public.logbook_templates t
  SET is_active = true, updated_at = clock_timestamp()
  WHERE t.id = v_version.template_id AND t.is_active = false;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, reason, metadata)
  VALUES (
    v_actor_id, 'SPECIALTY_OPENED_TO_TRAINEES', 'LOGBOOK_TEMPLATE_VERSION', v_version.id, 'SUCCESS', v_note,
    jsonb_build_object('specialty_id', p_specialty_id, 'html_path', v_html_path, 'version_number', v_version.version_number)
  );

  RETURN jsonb_build_object(
    'template_version_id', v_version.id,
    'html_path', v_html_path,
    'status', 'PUBLISHED',
    'is_assignable', true
  );
END;
$$;
REVOKE ALL ON FUNCTION app_private.admin_open_specialty_to_trainees(uuid, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_open_specialty_to_trainees(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_open_specialty_to_trainees(
  p_specialty_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.admin_open_specialty_to_trainees(p_specialty_id, p_note);
$$;
REVOKE ALL ON FUNCTION public.admin_open_specialty_to_trainees(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_open_specialty_to_trainees(uuid, text) TO authenticated;
