-- Year of study gets the new list (codes 1 to 5 = first to fifth year, 6 = internship year one,
-- 7 = internship year two, 8 = graduate) and a graduation year for graduates. The faculty is no
-- longer asked: everyone who signs up is in a medical faculty. The faculty_name column and its
-- data stay where they are; nothing reads it as required any more.
--
-- year_of_study already allows 1..12, so no change to that CHECK is needed and no existing row
-- is rewritten. Prod held no row with year 6 or 7 when this was written.

ALTER TABLE public.trainee_profiles
  ADD COLUMN IF NOT EXISTS graduation_year smallint;

ALTER TABLE public.trainee_profiles
  DROP CONSTRAINT IF EXISTS trainee_profiles_graduation_year_check;
ALTER TABLE public.trainee_profiles
  ADD CONSTRAINT trainee_profiles_graduation_year_check
  CHECK (graduation_year IS NULL OR (graduation_year BETWEEN 1990 AND 2100 AND year_of_study = 8));

-- The old four-argument functions (with p_faculty_name) are left in place on purpose, so the
-- portal that is live while this runs keeps saving until the new portal is deployed. Drop them
-- in a later migration once nothing calls them.

CREATE OR REPLACE FUNCTION app_private.update_current_trainee_profile(
  p_full_name text,
  p_university_name text,
  p_year_of_study smallint,
  p_graduation_year smallint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT app_private.is_trainee() THEN
    RAISE EXCEPTION 'Active trainee session required' USING ERRCODE = '42501';
  END IF;
  IF length(trim(coalesce(p_full_name, ''))) < 2 OR length(trim(p_full_name)) > 160
     OR length(trim(coalesce(p_university_name, ''))) < 2 OR length(trim(p_university_name)) > 200
     OR p_year_of_study IS NULL OR p_year_of_study NOT BETWEEN 1 AND 8 THEN
    RAISE EXCEPTION 'Complete your name, university, and valid year of study' USING ERRCODE = '22023';
  END IF;
  IF p_year_of_study = 8 AND (p_graduation_year IS NULL OR p_graduation_year NOT BETWEEN 1990 AND 2100) THEN
    RAISE EXCEPTION 'Complete your graduation year' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET full_name = trim(p_full_name)
  WHERE id = v_actor_id;

  UPDATE public.trainee_profiles
  SET university_name = trim(p_university_name),
      year_of_study = p_year_of_study,
      graduation_year = CASE WHEN p_year_of_study = 8 THEN p_graduation_year ELSE NULL END
  WHERE profile_id = v_actor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trainee profile was not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION app_private.update_current_trainee_profile(text, text, smallint, smallint)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.update_current_trainee_profile(text, text, smallint, smallint)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.update_current_trainee_profile(
  p_full_name text,
  p_university_name text,
  p_year_of_study smallint,
  p_graduation_year smallint DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.update_current_trainee_profile(p_full_name, p_university_name, p_year_of_study, p_graduation_year);
$$;
REVOKE ALL ON FUNCTION public.update_current_trainee_profile(text, text, smallint, smallint)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_current_trainee_profile(text, text, smallint, smallint)
  TO authenticated;
