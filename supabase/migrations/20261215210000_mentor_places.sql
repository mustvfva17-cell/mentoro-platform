-- A doctor's scope is every city where he has a clinic. Until now only the trainee had places:
-- intake_applications.preferred_places. A doctor had none, so nothing could be matched.
--
-- One row per place a doctor covers, keyed on the same reference list the applicant picks from
-- (public.training_places): a governorate_code with city_code NULL means the whole governorate,
-- a governorate_code with a city_code means that city. A doctor with a clinic in Cairo, Mansoura
-- and Mahalla is available in all three.

CREATE TABLE IF NOT EXISTS public.mentor_places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_profile_id uuid NOT NULL REFERENCES public.mentor_profiles(profile_id) ON DELETE CASCADE,
  governorate_code text NOT NULL,
  city_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS mentor_places_key
  ON public.mentor_places (mentor_profile_id, governorate_code, coalesce(city_code, ''));
CREATE INDEX IF NOT EXISTS mentor_places_governorate_idx
  ON public.mentor_places (governorate_code, city_code);

COMMENT ON TABLE public.mentor_places IS
  'Where a doctor can train: one row per governorate (city_code NULL, meaning anywhere in it) or per city. Set by an administrator from the doctor form.';

ALTER TABLE public.mentor_places ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mentor_places_read ON public.mentor_places;
CREATE POLICY mentor_places_read ON public.mentor_places
  FOR SELECT TO authenticated USING (true);

REVOKE ALL ON TABLE public.mentor_places FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.mentor_places TO authenticated;

-- The codes must name places on the same list the applicant picks from, so the two sides of a
-- match always speak the same language.
CREATE OR REPLACE FUNCTION app_private.validate_mentor_places()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.training_places t
    WHERE (NEW.city_code IS NULL AND t.governorate_code = NEW.governorate_code AND t.city_code IS NULL)
       OR (NEW.city_code IS NOT NULL AND t.governorate_code = NEW.governorate_code AND t.city_code = NEW.city_code)
  ) THEN
    RAISE EXCEPTION 'That place is not on the list' USING ERRCODE = 'MR013';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mentor_places_valid ON public.mentor_places;
CREATE TRIGGER mentor_places_valid
  BEFORE INSERT OR UPDATE ON public.mentor_places
  FOR EACH ROW EXECUTE FUNCTION app_private.validate_mentor_places();

-- Replace a doctor's places in one call: the form posts the whole set, so a removal is simply a
-- place that is no longer in the list.
CREATE OR REPLACE FUNCTION public.admin_set_mentor_places(
  p_mentor_profile_id uuid,
  p_places text[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_codes text[] := coalesce(p_places, '{}'::text[]);
  v_place text;
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  IF NOT EXISTS (SELECT 1 FROM public.mentor_profiles m WHERE m.profile_id = p_mentor_profile_id) THEN
    RAISE EXCEPTION 'That doctor does not exist' USING ERRCODE = 'MR007';
  END IF;
  IF cardinality(v_codes) > 24 THEN
    RAISE EXCEPTION 'Pick at most twenty-four places' USING ERRCODE = 'MR013';
  END IF;
  IF cardinality(v_codes) <> cardinality(ARRAY(SELECT DISTINCT unnest(v_codes))) THEN
    RAISE EXCEPTION 'The same place was picked twice' USING ERRCODE = 'MR013';
  END IF;

  FOREACH v_place IN ARRAY v_codes LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.training_places t
      WHERE (position(':' in v_place) = 0 AND t.governorate_code = v_place AND t.city_code IS NULL)
         OR (position(':' in v_place) > 0 AND t.governorate_code = split_part(v_place, ':', 1) AND t.city_code = split_part(v_place, ':', 2))
    ) THEN
      RAISE EXCEPTION 'That place is not on the list' USING ERRCODE = 'MR013';
    END IF;
  END LOOP;

  DELETE FROM public.mentor_places WHERE mentor_profile_id = p_mentor_profile_id;

  INSERT INTO public.mentor_places (mentor_profile_id, governorate_code, city_code, created_by)
  SELECT p_mentor_profile_id,
         CASE WHEN position(':' in code) = 0 THEN code ELSE split_part(code, ':', 1) END,
         CASE WHEN position(':' in code) = 0 THEN NULL ELSE split_part(code, ':', 2) END,
         auth.uid()
  FROM unnest(v_codes) AS code;

  RETURN public.admin_mentor_places(p_mentor_profile_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_places(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_places(uuid, text[]) TO authenticated;

-- The form reads one doctor's places back in the same code form it posts.
CREATE OR REPLACE FUNCTION public.admin_mentor_places(p_mentor_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');
  RETURN jsonb_build_object(
    'places', coalesce((
      SELECT jsonb_agg(CASE WHEN mp.city_code IS NULL THEN mp.governorate_code
                            ELSE mp.governorate_code || ':' || mp.city_code END
             ORDER BY mp.governorate_code, coalesce(mp.city_code, ''))
      FROM public.mentor_places mp
      WHERE mp.mentor_profile_id = p_mentor_profile_id
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_mentor_places(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mentor_places(uuid) TO authenticated;

-- The line on the Requests tab: how many open requests sit in a governorate no doctor covers,
-- counting a request as covered when a doctor covers its governorate whole or covers its city.
CREATE OR REPLACE FUNCTION public.admin_place_coverage()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_rows jsonb;
  v_uncovered integer;
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  WITH open_apps AS (
    SELECT a.id,
           CASE WHEN position(':' in p) = 0 THEN p ELSE split_part(p, ':', 1) END AS governorate_code,
           CASE WHEN position(':' in p) = 0 THEN NULL ELSE split_part(p, ':', 2) END AS city_code
    FROM public.intake_applications a
    CROSS JOIN LATERAL unnest(a.preferred_places) AS p
    WHERE a.status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED')
  ), covered AS (
    SELECT oa.*,
           EXISTS (
             SELECT 1 FROM public.mentor_places mp
             JOIN public.mentor_profiles m ON m.profile_id = mp.mentor_profile_id
             WHERE m.profile_status = 'APPROVED'
               AND mp.governorate_code = oa.governorate_code
               AND (mp.city_code IS NULL OR mp.city_code = oa.city_code)
           ) AS has_doctor
    FROM open_apps oa
  ), per_gov AS (
    SELECT c.governorate_code,
           count(DISTINCT c.id) AS requests,
           bool_or(c.has_doctor) AS has_doctor
    FROM covered c
    GROUP BY c.governorate_code
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'governorate_code', g.governorate_code,
           'governorate_ar', coalesce(t.governorate_ar, g.governorate_code),
           'requests', g.requests,
           'has_doctor', g.has_doctor
         ) ORDER BY g.requests DESC, g.governorate_code), '[]'::jsonb),
         coalesce(sum(CASE WHEN g.has_doctor THEN 0 ELSE g.requests END), 0)::integer
    INTO v_rows, v_uncovered
  FROM per_gov g
  LEFT JOIN public.training_places t
    ON t.governorate_code = g.governorate_code AND t.city_code IS NULL;

  RETURN jsonb_build_object('governorates', v_rows, 'uncovered_requests', v_uncovered);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_place_coverage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_place_coverage() TO authenticated;
