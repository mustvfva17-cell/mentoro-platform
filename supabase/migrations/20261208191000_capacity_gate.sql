-- Capacity gates admission.
--
-- Until now a specialty with no seats set admitted people through the queue's accept button:
-- admin_decide_application skipped every capacity check when intake_capacity_configured()
-- was false and enrolled the applicant with a NULL mentor. And seats counted for every
-- mentor_profile row in the private roster, including mentors who are not approved to train.
--
-- After this migration:
--   * only capacity rows whose mentor has mentor_profiles.profile_status = 'APPROVED' count as
--     configured capacity, as free seats, and as an offer target;
--   * public.admin_set_mentor_capacity refuses a mentor who is not approved to train (MR011);
--   * public.admin_decide_application refuses ACCEPT when the specialty has no such seat
--     capacity (MR010), so no admission can happen without a seat behind it.
--   * app_private.intake_has_free_seat no longer reports a free seat for an unconfigured
--     specialty: with the gate above, unconfigured means nobody can be admitted.

CREATE OR REPLACE FUNCTION app_private.intake_capacity_configured(p_specialty uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.mentor_capacity c
    JOIN public.mentor_profiles m ON m.profile_id = c.mentor_profile_id
    WHERE c.specialty_id = p_specialty
      AND m.profile_status = 'APPROVED'
  );
$$;

CREATE OR REPLACE FUNCTION app_private.intake_has_free_seat(p_specialty uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT app_private.intake_capacity_configured(p_specialty)
     AND EXISTS (
        SELECT 1
        FROM public.mentor_capacity c
        JOIN public.mentor_profiles m ON m.profile_id = c.mentor_profile_id
        WHERE c.specialty_id = p_specialty
          AND m.profile_status = 'APPROVED'
          AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
      );
$$;

CREATE OR REPLACE FUNCTION app_private.intake_next_mentor(p_specialty uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.mentor_profile_id
  FROM public.mentor_capacity c
  JOIN public.mentor_profiles m ON m.profile_id = c.mentor_profile_id
  WHERE c.specialty_id = p_specialty
    AND m.profile_status = 'APPROVED'
    AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
  ORDER BY (c.seats - app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)) DESC,
           c.mentor_profile_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_mentor_capacity(p_mentor uuid, p_specialty uuid, p_seats integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_DOCTORS');

  IF NOT EXISTS (SELECT 1 FROM public.mentor_profiles WHERE profile_id = p_mentor) THEN
    RAISE EXCEPTION 'That mentor does not exist' USING ERRCODE = 'MR007';
  END IF;
  -- Seats belong to a mentor who can actually train, not to the private roster.
  IF NOT EXISTS (
    SELECT 1 FROM public.mentor_profiles
    WHERE profile_id = p_mentor AND profile_status = 'APPROVED'
  ) THEN
    RAISE EXCEPTION 'That mentor is not approved to train yet' USING ERRCODE = 'MR011';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.specialties WHERE id = p_specialty) THEN
    RAISE EXCEPTION 'That specialty does not exist' USING ERRCODE = 'MR007';
  END IF;
  IF p_seats < 0 OR p_seats > 500 THEN
    RAISE EXCEPTION 'Seats must be between 0 and 500' USING ERRCODE = 'MR009';
  END IF;
  IF p_seats < app_private.intake_seats_taken(p_mentor, p_specialty) THEN
    RAISE EXCEPTION 'That mentor already has % accepted applicants in this specialty',
      app_private.intake_seats_taken(p_mentor, p_specialty) USING ERRCODE = 'MR009';
  END IF;

  INSERT INTO public.mentor_capacity (mentor_profile_id, specialty_id, seats, updated_at, updated_by)
  VALUES (p_mentor, p_specialty, p_seats, now(), auth.uid())
  ON CONFLICT (mentor_profile_id, specialty_id)
  DO UPDATE SET seats = excluded.seats, updated_at = now(), updated_by = auth.uid();

  -- Raising capacity can free a seat that the waiting list has been waiting for.
  PERFORM app_private.intake_offer_next(p_specialty);

  RETURN app_private.admin_list_applications();
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_mentor_capacity(uuid, uuid, integer) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_capacity(uuid, uuid, integer) TO authenticated;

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

  -- No seat, no admission: a specialty whose approved mentors have no seats set admits nobody.
  IF NOT v_configured THEN
    RAISE EXCEPTION 'No seat capacity is set for this specialty yet'
      USING ERRCODE = 'MR010';
  END IF;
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
