-- Signup and application are two different decisions.
--
-- A new account is a claim: a name, a university, a year, and a photo of a university card.
-- The mentoro team checks the university and the card, and only then does the account become
-- VERIFIED (app_private.admin_review_trainee_verification, unchanged here). Until that moment
-- the account can finish its profile and upload its card, and it cannot apply to anything.
--
-- Existing applications are untouched: this only refuses new ones. Nothing is deleted, and no
-- row in the queue changes status.
--
-- Additive and self-contained: one helper function and one replaced function.

-- ---------------------------------------------------------------------------
-- 1. What a profile still needs
-- ---------------------------------------------------------------------------
-- One place answers "is this profile complete", so the apply door, the student's screen and
-- any future caller cannot disagree about what complete means. The three fields are the ones
-- the signup form asks for and the ones the queue shows the reviewer.
CREATE OR REPLACE FUNCTION app_private.trainee_profile_missing_fields(p_profile_id uuid)
RETURNS text[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_trainee public.trainee_profiles%ROWTYPE;
  v_missing text[] := '{}';
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_profile_id;
  IF v_profile.id IS NULL THEN
    RETURN ARRAY['account'];
  END IF;

  IF length(btrim(coalesce(v_profile.full_name, ''))) < 2 THEN
    v_missing := v_missing || 'full_name';
  END IF;

  SELECT * INTO v_trainee FROM public.trainee_profiles WHERE profile_id = p_profile_id;
  IF v_trainee.profile_id IS NULL THEN
    RETURN v_missing || ARRAY['university_name', 'year_of_study'];
  END IF;

  IF length(btrim(coalesce(v_trainee.university_name, ''))) < 2 THEN
    v_missing := v_missing || 'university_name';
  END IF;

  IF v_trainee.year_of_study IS NULL OR v_trainee.year_of_study NOT BETWEEN 1 AND 8 THEN
    v_missing := v_missing || 'year_of_study';
  END IF;

  RETURN v_missing;
END;
$$;

REVOKE ALL ON FUNCTION app_private.trainee_profile_missing_fields(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The apply door checks both things before it writes a row
-- ---------------------------------------------------------------------------
-- Same function as before, with one block added after the profile lookup: the profile must be
-- complete, and the account must be approved. The two error codes are separate so the portal
-- can say the useful sentence instead of a generic failure.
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
  v_missing text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before applying' USING ERRCODE = 'MR001';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Finish your profile before applying' USING ERRCODE = 'MR003';
  END IF;

  -- Applying is the step after approval, never the step after signing up.
  v_missing := app_private.trainee_profile_missing_fields(v_uid);
  IF array_length(v_missing, 1) > 0 THEN
    RAISE EXCEPTION 'Complete your profile before applying: %', array_to_string(v_missing, ', ')
      USING ERRCODE = 'MR011';
  END IF;

  IF v_profile.account_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Your account is still being reviewed' USING ERRCODE = 'MR012';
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
