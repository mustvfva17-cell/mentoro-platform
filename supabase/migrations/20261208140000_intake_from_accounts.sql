-- ---------------------------------------------------------------------------
-- One queue, and every row in it belongs to an account.
--
-- The account-free application form and the trainee signup were two doors onto the same
-- question. The owner asked for one: a trainee signs up, picks a specialty, and that request
-- becomes an intake row tied to their account, ranked by the moment it was made. Nothing can
-- sit in the queue without an account behind it.
--
-- This migration adds the account link, moves the requests that are already waiting into the
-- queue, and makes acceptance in المتقدمين do the same work the approval screen does
-- (enrollment and logbook instance), so there is one decision and one place it lands.
-- ---------------------------------------------------------------------------

-- 1. The row belongs to an account ------------------------------------------------------------
ALTER TABLE public.intake_applications
  ADD COLUMN IF NOT EXISTS profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.intake_applications.profile_id IS
  'The account behind the application. Null only on rows written before accounts were required.';

-- One live application per account and specialty, the same rule the old access table enforced.
CREATE UNIQUE INDEX IF NOT EXISTS intake_one_live_per_account_specialty
  ON public.intake_applications (profile_id, specialty_id)
  WHERE profile_id IS NOT NULL
    AND status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED');

-- 2. The requests that are already waiting move into the queue --------------------------------
-- Ranked by when each trainee asked, so the people who have been waiting longest keep their
-- place. A request that already has a live intake row is left alone.
WITH pending AS (
  SELECT a.trainee_profile_id,
         a.specialty_id,
         a.request_note,
         a.requested_at,
         row_number() OVER (PARTITION BY a.specialty_id ORDER BY a.requested_at, a.id) AS rn
  FROM public.trainee_specialty_access a
  WHERE a.status = 'REQUESTED'
    AND a.trainee_profile_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.intake_applications x
      WHERE x.profile_id = a.trainee_profile_id
        AND x.specialty_id = a.specialty_id
        AND x.status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED')
    )
), base AS (
  SELECT specialty_id, coalesce(max(rank_position), 0) AS taken
  FROM public.intake_applications
  GROUP BY specialty_id
)
INSERT INTO public.intake_applications (
  profile_id, full_name, email, phone, specialty_id, note, status, rank_position, submitted_at
)
SELECT p.trainee_profile_id,
       coalesce(nullif(btrim(pr.full_name), ''), pr.email, ''),
       coalesce(pr.email, ''),
       tp.contact_phone,
       p.specialty_id,
       p.request_note,
       'UNDER_REVIEW',
       coalesce(b.taken, 0) + p.rn,
       p.requested_at
FROM pending p
JOIN public.profiles pr ON pr.id = p.trainee_profile_id
LEFT JOIN public.trainee_profiles tp ON tp.profile_id = p.trainee_profile_id
LEFT JOIN base b ON b.specialty_id = p.specialty_id;

-- 3. Capacity that has not been set is not a full specialty -----------------------------------
-- A mentor with no capacity row has not been given a limit yet. Reading that as "no room"
-- would send every accepted applicant to the waiting list on a fresh install.
CREATE OR REPLACE FUNCTION app_private.intake_capacity_configured(p_specialty uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.mentor_capacity c WHERE c.specialty_id = p_specialty);
$$;

CREATE OR REPLACE FUNCTION app_private.intake_has_free_seat(p_specialty uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NOT app_private.intake_capacity_configured(p_specialty)
      OR EXISTS (
        SELECT 1
        FROM public.mentor_capacity c
        WHERE c.specialty_id = p_specialty
          AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
      );
$$;

-- 4. Applying is something an account does -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_intake_application(
  p_specialty_slug text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_specialty public.specialties%ROWTYPE;
  v_phone text;
  v_rank integer;
  v_status text;
  v_row public.intake_applications%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before applying' USING ERRCODE = 'MR001';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Finish your profile before applying' USING ERRCODE = 'MR003';
  END IF;

  SELECT * INTO v_specialty
  FROM public.specialties
  WHERE slug = btrim(coalesce(p_specialty_slug, '')) AND is_active;

  IF v_specialty.id IS NULL THEN
    RAISE EXCEPTION 'That specialty is not open for applications' USING ERRCODE = 'MR007';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.intake_applications a
    WHERE a.profile_id = v_uid
      AND a.specialty_id = v_specialty.id
      AND a.status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED')
  ) THEN
    RAISE EXCEPTION 'You already have a live application for that specialty' USING ERRCODE = 'MR008';
  END IF;

  SELECT contact_phone INTO v_phone FROM public.trainee_profiles WHERE profile_id = v_uid;

  SELECT coalesce(max(a.rank_position), 0) + 1 INTO v_rank
  FROM public.intake_applications a
  WHERE a.specialty_id = v_specialty.id;

  v_status := CASE WHEN app_private.intake_has_free_seat(v_specialty.id) THEN 'UNDER_REVIEW' ELSE 'WAITING' END;

  INSERT INTO public.intake_applications (
    profile_id, full_name, email, phone, specialty_id, note, status, rank_position
  ) VALUES (
    v_uid,
    coalesce(nullif(btrim(v_profile.full_name), ''), v_profile.email),
    coalesce(v_profile.email, ''),
    nullif(btrim(coalesce(v_phone, '')), ''),
    v_specialty.id,
    nullif(btrim(coalesce(p_note, '')), ''),
    v_status,
    v_rank
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status,
    'rank_position', v_row.rank_position,
    'position', CASE WHEN v_row.status = 'WAITING'
                     THEN app_private.intake_waiting_position(v_row.id) ELSE NULL END,
    'specialty_slug', v_specialty.slug,
    'specialty_ar', coalesce(v_specialty.name_ar, v_specialty.name_en),
    'specialty_en', v_specialty.name_en,
    'submitted_at', v_row.submitted_at
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'You already have a live application for that specialty' USING ERRCODE = 'MR008';
END;
$$;

REVOKE ALL ON FUNCTION public.request_intake_application(text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.request_intake_application(text, text) TO authenticated;

-- The account-free door closes: a row in the queue always has an account behind it.
DROP FUNCTION IF EXISTS public.submit_intake_application(text, text, text, text, text);

-- The trainee's own view of their place in the queue.
CREATE OR REPLACE FUNCTION public.my_intake_applications()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'submitted_at' DESC), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object(
      'id', a.id,
      'status', a.status,
      'specialty_slug', s.slug,
      'specialty_ar', coalesce(s.name_ar, s.name_en),
      'specialty_en', s.name_en,
      'submitted_at', a.submitted_at,
      'decided_at', a.decided_at,
      'note', a.note,
      'offer_expires_at', a.offer_expires_at,
      'position', CASE WHEN a.status IN ('WAITING', 'OFFERED')
                       THEN app_private.intake_waiting_position(a.id) ELSE NULL END
    ) AS row
    FROM public.intake_applications a
    JOIN public.specialties s ON s.id = a.specialty_id
    WHERE a.profile_id = auth.uid()
  ) rows;
$$;

REVOKE ALL ON FUNCTION public.my_intake_applications() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.my_intake_applications() TO authenticated;

-- One row, for the notifier: the caller's own application, or nothing.
CREATE OR REPLACE FUNCTION public.my_intake_application(p_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', a.id,
    'status', a.status,
    'submitted_at', a.submitted_at,
    'specialty_id', a.specialty_id,
    'specialty_ar', coalesce(s.name_ar, s.name_en),
    'specialty_en', s.name_en
  )
  FROM public.intake_applications a
  JOIN public.specialties s ON s.id = a.specialty_id
  WHERE a.id = p_id AND a.profile_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.my_intake_application(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.my_intake_application(uuid) TO authenticated;

-- The old request call keeps its name and now writes the queue row instead of a second kind of
-- request. Its return shape changes from an access id to the application, so it is dropped and
-- recreated; the portal reads the new shape.
DROP FUNCTION IF EXISTS public.request_specialty_access(uuid, text);

CREATE OR REPLACE FUNCTION public.request_specialty_access(
  p_specialty_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_slug text;
BEGIN
  SELECT slug INTO v_slug FROM public.specialties WHERE id = p_specialty_id;
  IF v_slug IS NULL THEN
    RAISE EXCEPTION 'That specialty does not exist' USING ERRCODE = 'MR007';
  END IF;
  RETURN public.request_intake_application(v_slug, p_note);
END;
$$;

REVOKE ALL ON FUNCTION public.request_specialty_access(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.request_specialty_access(uuid, text) TO authenticated;

-- 5. Offers only exist where a limit exists ---------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.intake_offer_next(p_specialty uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next uuid;
  v_mentor uuid;
BEGIN
  IF NOT app_private.intake_capacity_configured(p_specialty) THEN
    RETURN NULL;
  END IF;

  IF NOT app_private.intake_has_free_seat(p_specialty) THEN
    RETURN NULL;
  END IF;

  SELECT a.id INTO v_next
  FROM public.intake_applications a
  WHERE a.specialty_id = p_specialty
    AND a.status IN ('UNDER_REVIEW', 'WAITING')
  ORDER BY a.rank_position
  LIMIT 1;

  IF v_next IS NULL THEN
    RETURN NULL;
  END IF;

  v_mentor := app_private.intake_next_mentor(p_specialty);

  UPDATE public.intake_applications
  SET status = 'OFFERED',
      mentor_profile_id = v_mentor,
      offered_at = now(),
      offer_expires_at = now() + interval '48 hours',
      updated_at = now()
  WHERE id = v_next;

  RETURN v_next;
END;
$$;

-- 6. The admin list carries the account -------------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.admin_list_applications()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_applications jsonb;
  v_capacity jsonb;
BEGIN
  PERFORM app_private.expire_intake_offers();

  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'rank_sort'), '[]'::jsonb) INTO v_applications
  FROM (
    SELECT jsonb_build_object(
      'id', a.id,
      'profile_id', a.profile_id,
      'has_account', a.profile_id IS NOT NULL,
      'full_name', a.full_name,
      'email', a.email,
      'phone', a.phone,
      'note', a.note,
      'status', a.status,
      'rank_position', a.rank_position,
      'waiting_position', CASE WHEN a.status IN ('WAITING', 'OFFERED')
                               THEN app_private.intake_waiting_position(a.id) ELSE NULL END,
      'submitted_at', a.submitted_at,
      'offer_expires_at', a.offer_expires_at,
      'mentor', coalesce(nullif(btrim(mp.display_name), ''), mentor.full_name, mentor.email),
      'specialty_id', a.specialty_id,
      'specialty_slug', s.slug,
      'specialty_ar', coalesce(s.name_ar, s.name_en),
      'specialty_en', s.name_en,
      'rank_sort', lpad(a.rank_position::text, 9, '0')
    ) AS row
    FROM public.intake_applications a
    JOIN public.specialties s ON s.id = a.specialty_id
    LEFT JOIN public.mentor_profiles mp ON mp.profile_id = a.mentor_profile_id
    LEFT JOIN public.profiles mentor ON mentor.id = a.mentor_profile_id
  ) rows;

  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'specialty_en', row ->> 'mentor'), '[]'::jsonb) INTO v_capacity
  FROM (
    SELECT jsonb_build_object(
      'mentor_profile_id', c.mentor_profile_id,
      'mentor', coalesce(nullif(btrim(mp.display_name), ''), p.full_name, p.email),
      'specialty_id', c.specialty_id,
      'specialty_slug', s.slug,
      'specialty_ar', coalesce(s.name_ar, s.name_en),
      'specialty_en', s.name_en,
      'seats', c.seats,
      'taken', app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id),
      'free', c.seats - app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
    ) AS row
    FROM public.mentor_capacity c
    JOIN public.specialties s ON s.id = c.specialty_id
    JOIN public.mentor_profiles mp ON mp.profile_id = c.mentor_profile_id
    LEFT JOIN public.profiles p ON p.id = c.mentor_profile_id
  ) rows;

  RETURN jsonb_build_object('applications', v_applications, 'capacity', v_capacity);
END;
$$;

-- 7. Accepting in المتقدمين is the approval ----------------------------------------------------
-- The old approval screen built the enrollment; the queue must do the same work, or "accepted"
-- would mean nothing to the trainee. One decision, one place it lands.
CREATE OR REPLACE FUNCTION public.admin_decide_application(
  p_id uuid,
  p_decision text,
  p_mentor uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.intake_applications%ROWTYPE;
  v_mentor uuid;
  v_actor uuid := auth.uid();
  v_access_id uuid;
  v_configured boolean;
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  IF p_decision NOT IN ('ACCEPT', 'DECLINE') THEN
    RAISE EXCEPTION 'Decision must be ACCEPT or DECLINE' USING ERRCODE = 'MR009';
  END IF;

  SELECT * INTO v_row FROM public.intake_applications WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'That application does not exist' USING ERRCODE = 'MR007';
  END IF;

  IF p_decision = 'DECLINE' THEN
    UPDATE public.intake_applications
    SET status = 'DECLINED', decided_at = now(), decided_by = v_actor,
        offered_at = NULL, offer_expires_at = NULL, updated_at = now()
    WHERE id = p_id;

    UPDATE public.trainee_specialty_access
    SET status = 'REJECTED', decided_by = v_actor, decided_at = clock_timestamp()
    WHERE trainee_profile_id = v_row.profile_id
      AND specialty_id = v_row.specialty_id
      AND status = 'REQUESTED';

    IF v_row.status = 'ACCEPTED' THEN
      PERFORM app_private.intake_offer_next(v_row.specialty_id);
    END IF;

    RETURN app_private.admin_list_applications();
  END IF;

  IF v_row.status = 'ACCEPTED' THEN
    RETURN app_private.admin_list_applications();
  END IF;

  v_configured := app_private.intake_capacity_configured(v_row.specialty_id);
  v_mentor := coalesce(p_mentor, v_row.mentor_profile_id,
                       CASE WHEN v_configured THEN app_private.intake_next_mentor(v_row.specialty_id) END);

  IF v_configured AND (v_mentor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.mentor_capacity c
    WHERE c.mentor_profile_id = v_mentor
      AND c.specialty_id = v_row.specialty_id
      AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
  )) THEN
    -- Every mentor in this specialty is full: the applicant overflows into the numbered list.
    UPDATE public.intake_applications
    SET status = 'WAITING', mentor_profile_id = NULL, offered_at = NULL,
        offer_expires_at = NULL, updated_at = now()
    WHERE id = p_id;

    RETURN app_private.admin_list_applications();
  END IF;

  IF v_row.profile_id IS NULL THEN
    RAISE EXCEPTION 'That application has no account behind it, so there is nobody to enrol'
      USING ERRCODE = 'MR007';
  END IF;

  -- The request row the approval screen expects, created here if the queue is the first place
  -- this person was seen.
  SELECT id INTO v_access_id
  FROM public.trainee_specialty_access
  WHERE trainee_profile_id = v_row.profile_id
    AND specialty_id = v_row.specialty_id
    AND status = 'REQUESTED'
  ORDER BY requested_at DESC
  LIMIT 1;

  IF v_access_id IS NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.trainee_specialty_access
      WHERE trainee_profile_id = v_row.profile_id
        AND specialty_id = v_row.specialty_id
        AND status = 'APPROVED'
    ) THEN
      RAISE EXCEPTION 'This trainee already holds an approved place in that specialty'
        USING ERRCODE = 'MR008';
    END IF;

    INSERT INTO public.trainee_specialty_access (
      trainee_profile_id, specialty_id, status, requested_at, request_note
    ) VALUES (
      v_row.profile_id, v_row.specialty_id, 'REQUESTED', v_row.submitted_at, v_row.note
    )
    RETURNING id INTO v_access_id;
  END IF;

  -- Enrollment, logbook instance and audit, the same transaction the approval screen runs.
  PERFORM app_private.admin_decide_specialty_access(v_access_id, 'APPROVE', NULL, NULL);

  UPDATE public.intake_applications
  SET status = 'ACCEPTED', mentor_profile_id = v_mentor, decided_at = now(), decided_by = v_actor,
      offered_at = NULL, offer_expires_at = NULL, updated_at = now()
  WHERE id = p_id;

  RETURN app_private.admin_list_applications();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_application(uuid, text, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_decide_application(uuid, text, uuid) TO authenticated;
