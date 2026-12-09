-- A declined application leaves the queue.
--
-- Declining kept the row in the administrator's list with its rank, so a rejected request went on
-- sitting among the pending ones. This migration makes the queue show only what is still live:
--   * admin_list_applications no longer returns DECLINED rows, so the list and every specialty
--     count are computed from the same set and cannot disagree;
--   * the row itself stays, with its decision, its timestamp and its decider, so nothing is lost;
--   * declining renumbers the rest of that specialty 1..n, so the positions behind the declined
--     one close up instead of reading 1, 2, 4.
--
-- EXPIRED is deliberately still listed: the applicant did not decline and can be offered again.
-- ACCEPTED is still listed, as accepted, because it is the record of who was let in.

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
      'phone', coalesce(nullif(btrim(a.phone), ''), nullif(btrim(tp.contact_phone), '')),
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
      -- The account behind the row.
      'account_created_at', pr.created_at,
      'account_status', pr.account_status,
      'email_confirmed', coalesce((SELECT u.email_confirmed_at IS NOT NULL
                                   FROM auth.users u WHERE u.id = a.profile_id), false),
      'university_name', tp.university_name,
      'year_of_study', tp.year_of_study,
      'graduation_year', tp.graduation_year,
      -- Object paths only. The bytes are fetched with a short-lived signed URL by the admin
      -- session, so this payload is useless to anyone without APPROVE_REQUESTS.
      'documents', doc.docs,
      'rank_sort', lpad(a.rank_position::text, 9, '0')
    ) AS row
    FROM public.intake_applications a
    JOIN public.specialties s ON s.id = a.specialty_id
    LEFT JOIN public.mentor_profiles mp ON mp.profile_id = a.mentor_profile_id
    LEFT JOIN public.profiles mentor ON mentor.id = a.mentor_profile_id
    LEFT JOIN public.profiles pr ON pr.id = a.profile_id
    LEFT JOIN public.trainee_profiles tp ON tp.profile_id = a.profile_id
    LEFT JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', d.id,
               'document_type', d.document_type,
               'status', d.status,
               'object_path', d.object_path,
               'created_at', d.created_at
             ) ORDER BY d.created_at DESC), '[]'::jsonb) AS docs
      FROM public.verification_documents d
      WHERE d.trainee_profile_id = a.profile_id
    ) doc ON true
    -- A declined application has left the queue. The row keeps its decision and its
    -- timestamp; it is simply not listed, so the list and every specialty total agree.
    WHERE a.status <> 'DECLINED'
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

    -- The queue reads 1..n. With the declined row gone, the positions behind it close up,
    -- so the administrator never sees 1, 2, 4 in a specialty.
    WITH ordered AS (
      SELECT a.id, row_number() OVER (
               ORDER BY (a.status = 'DECLINED'), a.rank_position, a.submitted_at, a.id
             ) AS rn
      FROM public.intake_applications a
      WHERE a.specialty_id = v_row.specialty_id
    )
    UPDATE public.intake_applications a
    SET rank_position = ordered.rn, updated_at = now()
    FROM ordered
    WHERE a.id = ordered.id
      AND a.rank_position IS DISTINCT FROM ordered.rn;

    RETURN app_private.admin_list_applications();
  END IF;

  IF v_row.status = 'ACCEPTED' THEN
    RETURN app_private.admin_list_applications();
  END IF;

  v_configured := app_private.intake_capacity_configured(v_row.specialty_id);

  -- No approved mentor in this specialty: admit anyway, with no mentor assigned. This is the
  -- deliberate relaxation described at the top of this file.
  v_mentor := coalesce(p_mentor, v_row.mentor_profile_id,
                       CASE WHEN v_configured THEN app_private.intake_next_mentor(v_row.specialty_id) END);

  IF v_configured AND (v_mentor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.mentor_capacity c
    WHERE c.mentor_profile_id = v_mentor
      AND c.specialty_id = v_row.specialty_id
      AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
  )) THEN
    -- Every approved mentor in this specialty is full: the applicant overflows into the
    -- numbered list rather than being admitted without a seat.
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

  -- mentor_profile_id is NULL when the specialty has no approved mentor: an explicit
  -- unassigned admission, not a silent one.
  UPDATE public.intake_applications
  SET status = 'ACCEPTED', mentor_profile_id = v_mentor, decided_at = now(), decided_by = v_actor,
      offered_at = NULL, offer_expires_at = NULL, updated_at = now()
  WHERE id = p_id;

  RETURN app_private.admin_list_applications();
END;
$$;

-- One-time: close the gaps the old behaviour left behind, so every specialty reads 1..n again.
WITH ordered AS (
  SELECT a.id,
         row_number() OVER (
           PARTITION BY a.specialty_id
           ORDER BY (a.status = 'DECLINED'), a.rank_position, a.submitted_at, a.id
         ) AS rn
  FROM public.intake_applications a
)
UPDATE public.intake_applications a
SET rank_position = ordered.rn
FROM ordered
WHERE a.id = ordered.id
  AND a.rank_position IS DISTINCT FROM ordered.rn;
