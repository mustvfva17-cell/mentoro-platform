-- The city and its governorate were joined with an em dash. The migration that introduced it
-- carries the character correctly, but the copy that reached production did not: the function
-- body there holds the mojibake sequence c3a2 c280 c294, so every admin card printed
-- "6 أكتوبر â€" الجيزة" instead of "6 أكتوبر — الجيزة".
--
-- The separator is now an ASCII hyphen, which no editor, paste or transport can mangle. The
-- behaviour is otherwise identical: a code with a city part renders "city - governorate", a
-- code without one renders the governorate alone.
CREATE OR REPLACE FUNCTION public.training_places_for(p_codes text[])
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(
           CASE WHEN position(':' in c) = 0
                THEN (SELECT t.governorate_ar FROM public.training_places t
                       WHERE t.governorate_code = c AND t.city_code IS NULL)
                ELSE (SELECT t.city_ar || ' - ' || t.governorate_ar FROM public.training_places t
                       WHERE t.governorate_code = split_part(c, ':', 1) AND t.city_code = split_part(c, ':', 2))
           END ORDER BY c), '{}'::text[])
  FROM unnest(coalesce(p_codes, '{}'::text[])) AS c;
$$;
