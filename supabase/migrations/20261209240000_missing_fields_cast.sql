-- The apply door crashed instead of naming the missing fields -------------------------------
-- trainee_profile_missing_fields builds its answer by appending bare string literals to a
-- text[] variable. With an untyped literal on the right, `text[] || 'university_name'` can
-- resolve to array || array, which tries to read 'university_name' as an array literal and
-- raises 22P02 (malformed array literal) instead of returning the list.
--
-- The visible effect: an applicant with an incomplete profile who taps apply gets a database
-- error, not the MR011 sentence that tells them what to fill in. Casting each literal to text
-- makes the append unambiguous. Same function, same result otherwise.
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
    RETURN ARRAY['account']::text[];
  END IF;

  IF length(btrim(coalesce(v_profile.full_name, ''))) < 2 THEN
    v_missing := v_missing || 'full_name'::text;
  END IF;

  SELECT * INTO v_trainee FROM public.trainee_profiles WHERE profile_id = p_profile_id;
  IF v_trainee.profile_id IS NULL THEN
    RETURN v_missing || ARRAY['university_name', 'year_of_study']::text[];
  END IF;

  IF length(btrim(coalesce(v_trainee.university_name, ''))) < 2 THEN
    v_missing := v_missing || 'university_name'::text;
  END IF;

  IF v_trainee.year_of_study IS NULL OR v_trainee.year_of_study NOT BETWEEN 1 AND 8 THEN
    v_missing := v_missing || 'year_of_study'::text;
  END IF;

  RETURN v_missing;
END;
$$;
REVOKE ALL ON FUNCTION app_private.trainee_profile_missing_fields(uuid) FROM PUBLIC, anon, authenticated;
