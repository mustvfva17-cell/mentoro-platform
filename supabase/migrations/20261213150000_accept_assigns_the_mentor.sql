-- The queue accept resolves the next approved doctor and then threw it away: the enrollment it
-- created carried no mentor, so every trainee admitted through the queue landed unassigned.
-- Two changes: a DIRECT enrollment may now carry the mentor the accept resolved, and
-- admin_decide_application stamps that mentor on the enrollment it creates.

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
      AND offering_id IS NULL
      AND slot_id IS NULL
      AND starts_at IS NOT NULL)
  );

COMMENT ON COLUMN public.training_enrollments.kind IS
  'MENTORED: created from a mentor-approved application and a training slot. DIRECT: created by an administrator approving a specialty access request; owns one logbook instance, and carries the mentor the queue resolved when the specialty has an approved doctor with a free seat.';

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

  -- The enrollment the approval just created is DIRECT, and until now it kept no mentor even
  -- though this function had already resolved one. Stamp it on the enrollment so the trainee's
  -- logbook and the doctor's roster both know whose student this is.
  IF v_mentor IS NOT NULL THEN
    UPDATE public.training_enrollments
    SET mentor_profile_id = v_mentor
    WHERE trainee_profile_id = v_row.profile_id
      AND specialty_id = v_row.specialty_id
      AND kind = 'DIRECT'
      AND status = 'ACTIVE';
  END IF;


  -- mentor_profile_id is NULL when the specialty has no approved mentor: an explicit
  -- unassigned admission, not a silent one.
  UPDATE public.intake_applications
  SET status = 'ACCEPTED', mentor_profile_id = v_mentor, decided_at = now(), decided_by = v_actor,
      offered_at = NULL, offer_expires_at = NULL, updated_at = now()
  WHERE id = p_id;

  RETURN app_private.admin_list_applications();
END;
$$;
