-- Admission no longer needs an approved doctor on the other end.
--
-- 20261208191000_capacity_gate made ACCEPT refuse with MR010 whenever a specialty had no
-- capacity row behind an APPROVED mentor. With only two approved mentors on the platform, that
-- closed acceptance in every other specialty and told the administrator a doctor had to be
-- registered first. The administrator asked for the opposite: the queue must keep working
-- without asking him for a doctor.
--
-- This migration is a deliberate relaxation of that gate, and only that gate:
--   * a specialty with no approved mentor capacity now admits. The enrollment is created with
--     mentor_profile_id NULL, explicitly, and the application row records mentor_profile_id NULL
--     as well, so an unassigned admission is visible rather than implied;
--   * the refusal that remains is the real capacity conflict: an approved mentor exists in the
--     specialty but every seat is taken. That still overflows into the numbered waiting list
--     (status WAITING), which is a queue position, not a refusal.
--
-- Nothing else about the function changes: same permissions, same DECLINE path, same
-- enrollment transaction.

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
REVOKE ALL ON FUNCTION public.admin_decide_application(uuid, text, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_decide_application(uuid, text, uuid) TO authenticated;
