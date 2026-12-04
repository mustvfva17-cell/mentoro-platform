-- Close the mentor-review guard on directly assigned enrollments.
--
-- mentor_review_html_logbook_item compared the actor to the enrollment's mentor with
-- `v_actor_id <> v_mentor_id`. A DIRECT enrollment has no mentor, so that comparison is NULL,
-- and for an actor who is a mentor the whole condition collapsed to NULL and the IF never
-- fired: any mentor could review any directly assigned trainee's logbook, across trainees.
-- A null mentor is now a refusal instead of a pass.
--
-- Same definition as 20261029102420_bind_html_logbook_review_integrity.sql with that one
-- line changed; the grants are restated so the re-created function keeps its ACL.

CREATE OR REPLACE FUNCTION app_private.mentor_review_html_logbook_item(
  p_instance_id uuid,
  p_item_id text,
  p_item_type text,
  p_decision text,
  p_feedback text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_trainee_id uuid;
  v_mentor_id uuid;
  v_enrollment_status text;
  v_archived_at timestamptz;
  v_template_definition jsonb;
  v_state jsonb;
  v_revision bigint;
  v_item jsonb;
  v_item_digest text;
  v_review_id uuid;
  v_created_at timestamptz;
  v_feedback text := nullif(trim(coalesce(p_feedback, '')), '');
BEGIN
  IF v_actor_id IS NULL OR p_instance_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated logbook review is required' USING ERRCODE = '42501';
  END IF;

  IF nullif(trim(coalesce(p_item_id, '')), '') IS NULL OR length(p_item_id) > 120 THEN
    RAISE EXCEPTION 'A valid HTML logbook item identifier is required' USING ERRCODE = '22023';
  END IF;

  IF coalesce(p_item_type, '') NOT IN ('session', 'case', 'procedure', 'discussion', 'emergency') THEN
    RAISE EXCEPTION 'Unsupported HTML logbook item type' USING ERRCODE = '22023';
  END IF;

  IF coalesce(p_decision, '') NOT IN ('VERIFIED', 'FEEDBACK', 'NEEDS_REVISION') THEN
    RAISE EXCEPTION 'Choose a supported mentor review decision' USING ERRCODE = '22023';
  END IF;

  IF length(coalesce(p_feedback, '')) > 2000
     OR (p_decision IN ('FEEDBACK', 'NEEDS_REVISION') AND length(coalesce(v_feedback, '')) < 5) THEN
    RAISE EXCEPTION 'Feedback or a revision request needs a note of 5–2000 characters' USING ERRCODE = '22023';
  END IF;

  SELECT e.trainee_profile_id, e.mentor_profile_id, e.status, li.archived_at, tv.template_definition
    INTO v_trainee_id, v_mentor_id, v_enrollment_status, v_archived_at, v_template_definition
  FROM public.logbook_instances li
  JOIN public.training_enrollments e ON e.id = li.enrollment_id
  JOIN public.logbook_template_versions tv ON tv.id = li.template_version_id
  WHERE li.id = p_instance_id
  FOR UPDATE OF li;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Logbook instance not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_mentor_id IS NULL OR v_actor_id <> v_mentor_id OR NOT app_private.is_mentor() THEN
    RAISE EXCEPTION 'Only the mentor assigned to this training can review its HTML entries' USING ERRCODE = '42501';
  END IF;

  IF v_archived_at IS NOT NULL OR v_enrollment_status NOT IN ('CONFIRMED', 'ACTIVE', 'COMPLETED') THEN
    RAISE EXCEPTION 'This training logbook is not open for mentor review' USING ERRCODE = '55000';
  END IF;

  IF v_template_definition ->> 'renderer' IS DISTINCT FROM 'HTML'
     OR coalesce(v_template_definition ->> 'html_path', '') NOT IN (
       '/logbooks/medical-oncology/index.html',
       '/logbooks/general-surgery/index.html'
     ) THEN
    RAISE EXCEPTION 'This instance is not assigned to a registered HTML logbook' USING ERRCODE = '22023';
  END IF;

  SELECT s.state, s.revision INTO v_state, v_revision
  FROM public.logbook_html_states s
  WHERE s.instance_id = p_instance_id
  FOR SHARE;

  IF NOT FOUND OR jsonb_typeof(v_state) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'No saved HTML logbook state exists for this training yet' USING ERRCODE = 'P0002';
  END IF;

  v_item := app_private.get_html_logbook_review_item(v_state, p_item_type, p_item_id);
  IF v_item IS NULL THEN
    RAISE EXCEPTION 'The selected item is missing or its identifier is duplicated within this logbook entry type'
      USING ERRCODE = '22023';
  END IF;
  v_item_digest := pg_catalog.encode(extensions.digest(v_item::text, 'sha256'), 'hex');

  INSERT INTO public.logbook_html_item_reviews(
    instance_id, item_id, item_type, decision, feedback, reviewer_profile_id,
    item_digest, reviewed_state_revision
  ) VALUES (
    p_instance_id, p_item_id, p_item_type, p_decision, v_feedback, v_actor_id,
    v_item_digest, v_revision
  )
  RETURNING id, created_at INTO v_review_id, v_created_at;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'MENTOR_HTML_ITEM_REVIEW_' || p_decision,
    'LOGBOOK_HTML_ITEM',
    p_instance_id,
    jsonb_build_object(
      'review_id', v_review_id,
      'item_id', p_item_id,
      'item_type', p_item_type,
      'decision', p_decision,
      'enrollment_status', v_enrollment_status
    )
  );

  RETURN jsonb_build_object(
    'id', v_review_id,
    'item_id', p_item_id,
    'item_type', p_item_type,
    'decision', p_decision,
    'feedback', v_feedback,
    'reviewer_profile_id', v_actor_id,
    'created_at', v_created_at,
    'reviewed_state_revision', v_revision,
    'is_current', true
  );
END;


REVOKE ALL ON FUNCTION app_private.mentor_review_html_logbook_item(uuid, text, text, text, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.mentor_review_html_logbook_item(uuid, text, text, text, text)
  TO authenticated;
