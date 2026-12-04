-- Keep the trainee's WhatsApp number.
--
-- The sign-up form asked for "رقم الموبايل (واتساب)" and told the trainee it is used for
-- notifications, then never wrote the value anywhere: it died in the browser. It is now
-- stored on the trainee profile through a narrow RPC, validated as an Egyptian mobile
-- number, and the review team sees it on the request card where it is actually useful.

ALTER TABLE public.trainee_profiles
  ADD COLUMN IF NOT EXISTS contact_phone text;

ALTER TABLE public.trainee_profiles
  DROP CONSTRAINT IF EXISTS trainee_profiles_contact_phone_check;
ALTER TABLE public.trainee_profiles
  ADD CONSTRAINT trainee_profiles_contact_phone_check
  CHECK (contact_phone IS NULL OR contact_phone ~ '^01[0-9]{9}$');

CREATE OR REPLACE FUNCTION app_private.set_my_contact_phone(p_phone text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
BEGIN
  IF v_actor_id IS NULL OR NOT app_private.is_trainee() THEN
    RAISE EXCEPTION 'Active trainee session required' USING ERRCODE = '42501';
  END IF;
  IF v_phone IS NULL OR v_phone !~ '^01[0-9]{9}$' THEN
    RAISE EXCEPTION 'Enter a valid Egyptian mobile number' USING ERRCODE = '22023';
  END IF;

  UPDATE public.trainee_profiles
  SET contact_phone = v_phone
  WHERE profile_id = v_actor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trainee profile was not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION app_private.set_my_contact_phone(text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.set_my_contact_phone(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_my_contact_phone(p_phone text)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.set_my_contact_phone(p_phone);
$$;
REVOKE ALL ON FUNCTION public.set_my_contact_phone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_contact_phone(text) TO authenticated;
