-- A public doctors page needs four things the mentor record did not have:
--
--   1. a specialty on the mentor itself, so a doctor can be listed under a specialty
--      before any training offering exists for it;
--   2. an Arabic name and an Arabic institution, because the page is Arabic first and
--      the record only held one language;
--   3. one short availability line a visitor can read without opening anything;
--   4. a public photo bucket, with the admin as the only writer.
--
-- The public read policy is tightened at the same time. It used to publish any row with
-- is_public set, whatever its review status, so a pending or rejected profile could be
-- read by a signed-out visitor. Public now means approved and public.

ALTER TABLE public.mentor_profiles
  ADD COLUMN IF NOT EXISTS display_name_ar text,
  ADD COLUMN IF NOT EXISTS institution_ar text,
  ADD COLUMN IF NOT EXISTS availability_note text,
  ADD COLUMN IF NOT EXISTS specialty_id uuid REFERENCES public.specialties(id) ON DELETE SET NULL;

ALTER TABLE public.mentor_profiles DROP CONSTRAINT IF EXISTS mentor_profiles_display_name_ar_len;
ALTER TABLE public.mentor_profiles ADD CONSTRAINT mentor_profiles_display_name_ar_len
  CHECK (display_name_ar IS NULL OR length(display_name_ar) <= 160);
ALTER TABLE public.mentor_profiles DROP CONSTRAINT IF EXISTS mentor_profiles_institution_ar_len;
ALTER TABLE public.mentor_profiles ADD CONSTRAINT mentor_profiles_institution_ar_len
  CHECK (institution_ar IS NULL OR length(institution_ar) <= 200);
ALTER TABLE public.mentor_profiles DROP CONSTRAINT IF EXISTS mentor_profiles_availability_note_len;
ALTER TABLE public.mentor_profiles ADD CONSTRAINT mentor_profiles_availability_note_len
  CHECK (availability_note IS NULL OR length(availability_note) <= 160);

CREATE INDEX IF NOT EXISTS mentor_profiles_public_listing_idx
  ON public.mentor_profiles (specialty_id, display_name)
  WHERE is_public AND profile_status = 'APPROVED';

DROP POLICY IF EXISTS mentor_profiles_public_or_owner_read ON public.mentor_profiles;
CREATE POLICY mentor_profiles_public_or_owner_read ON public.mentor_profiles
  FOR SELECT TO anon, authenticated
  USING (
    (is_public AND profile_status = 'APPROVED')
    OR profile_id = (SELECT auth.uid())
    OR (SELECT app_private.is_platform_admin())
  );

-- ---------------------------------------------------------------------------
-- Photos
-- ---------------------------------------------------------------------------
-- The bucket is public on purpose: a doctors page is a public page, and a public object
-- URL keeps the page free of signed-URL churn. Nothing but a doctor's own photo may be
-- stored here, so writes are admin-only and the size and type are bounded by the bucket.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('mentor-photos', 'mentor-photos', true, 4194304, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 4194304,
      allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS mentor_photos_public_read ON storage.objects;
CREATE POLICY mentor_photos_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'mentor-photos');

DROP POLICY IF EXISTS mentor_photos_admin_insert ON storage.objects;
CREATE POLICY mentor_photos_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'mentor-photos' AND (SELECT app_private.is_platform_admin()));

DROP POLICY IF EXISTS mentor_photos_admin_update ON storage.objects;
CREATE POLICY mentor_photos_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'mentor-photos' AND (SELECT app_private.is_platform_admin()))
  WITH CHECK (bucket_id = 'mentor-photos' AND (SELECT app_private.is_platform_admin()));

DROP POLICY IF EXISTS mentor_photos_admin_delete ON storage.objects;
CREATE POLICY mentor_photos_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'mentor-photos' AND (SELECT app_private.is_platform_admin()));

-- ---------------------------------------------------------------------------
-- Admin: list every mentor, edit one, add one
-- ---------------------------------------------------------------------------
-- The portal's admin screens go through public wrappers over SECURITY DEFINER functions,
-- so the browser never needs a service key and every write is checked against the signed-in
-- administrator inside the database.

CREATE OR REPLACE FUNCTION app_private.admin_list_mentors()
RETURNS TABLE (
  profile_id uuid,
  display_name text,
  display_name_ar text,
  professional_title text,
  institution text,
  institution_ar text,
  specialty_id uuid,
  specialty_slug text,
  specialty_name_ar text,
  specialty_name_en text,
  bio text,
  photo_path text,
  availability_note text,
  profile_status text,
  is_public boolean,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform admin session required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT mp.profile_id, mp.display_name, mp.display_name_ar, mp.professional_title,
           mp.institution, mp.institution_ar, mp.specialty_id,
           s.slug, s.name_ar, s.name_en,
           mp.bio, mp.photo_path, mp.availability_note, mp.profile_status, mp.is_public,
           mp.created_at, mp.updated_at
    FROM public.mentor_profiles mp
    LEFT JOIN public.specialties s ON s.id = mp.specialty_id
    ORDER BY (mp.is_public AND mp.profile_status = 'APPROVED') DESC, mp.display_name;
END;
$function$;
REVOKE ALL ON FUNCTION app_private.admin_list_mentors() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_list_mentors() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_mentors()
RETURNS TABLE (
  profile_id uuid,
  display_name text,
  display_name_ar text,
  professional_title text,
  institution text,
  institution_ar text,
  specialty_id uuid,
  specialty_slug text,
  specialty_name_ar text,
  specialty_name_en text,
  bio text,
  photo_path text,
  availability_note text,
  profile_status text,
  is_public boolean,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$ SELECT * FROM app_private.admin_list_mentors(); $function$;
REVOKE ALL ON FUNCTION public.admin_list_mentors() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_mentors() TO authenticated;

-- Add a doctor, or correct one that already exists.
--
-- A doctor who has not signed up yet has no auth account, and the page must be able to list
-- them anyway. p_profile_id NULL therefore creates a placeholder identity: an auth row with
-- no email, no password and no confirmation, a profile, the MENTOR role, and the mentor
-- record. It cannot sign in and it holds nothing but what the administrator typed. When the
-- doctor later registers, the administrator can hide this record and register the real one.
CREATE OR REPLACE FUNCTION app_private.admin_upsert_mentor(
  p_profile_id uuid,
  p_display_name text,
  p_display_name_ar text,
  p_professional_title text,
  p_institution text,
  p_institution_ar text,
  p_specialty_id uuid,
  p_bio text,
  p_availability_note text,
  p_photo_path text,
  p_is_public boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_id uuid := p_profile_id;
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
BEGIN
  IF v_actor IS NULL OR NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform admin session required' USING ERRCODE = '42501';
  END IF;
  IF v_name IS NULL OR length(v_name) > 160
     OR length(coalesce(p_display_name_ar, '')) > 160
     OR length(coalesce(p_professional_title, '')) > 160
     OR length(coalesce(p_institution, '')) > 200
     OR length(coalesce(p_institution_ar, '')) > 200
     OR length(coalesce(p_bio, '')) > 2000
     OR length(coalesce(p_availability_note, '')) > 160
     OR length(coalesce(p_photo_path, '')) > 400
  THEN
    RAISE EXCEPTION 'A name is required and every field must stay within its length limit' USING ERRCODE = '22023';
  END IF;
  IF p_specialty_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.specialties s WHERE s.id = p_specialty_id) THEN
    RAISE EXCEPTION 'That specialty does not exist' USING ERRCODE = '22023';
  END IF;

  IF v_id IS NULL THEN
    v_id := gen_random_uuid();
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    VALUES (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, NULL, NULL, now(), now());
    INSERT INTO public.profiles (id, email, full_name, account_status)
    VALUES (v_id, NULL, v_name, 'PENDING_VERIFICATION');
    INSERT INTO public.profile_roles (user_id, role, granted_by) VALUES (v_id, 'MENTOR', v_actor);
    INSERT INTO public.mentor_profiles (
      profile_id, display_name, display_name_ar, professional_title, institution, institution_ar,
      specialty_id, bio, availability_note, photo_path, profile_status, is_public
    ) VALUES (
      v_id, v_name, nullif(btrim(coalesce(p_display_name_ar, '')), ''), nullif(btrim(coalesce(p_professional_title, '')), ''),
      nullif(btrim(coalesce(p_institution, '')), ''), nullif(btrim(coalesce(p_institution_ar, '')), ''),
      p_specialty_id, nullif(btrim(coalesce(p_bio, '')), ''), nullif(btrim(coalesce(p_availability_note, '')), ''),
      nullif(btrim(coalesce(p_photo_path, '')), ''), 'APPROVED', coalesce(p_is_public, false)
    );
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.mentor_profiles mp WHERE mp.profile_id = v_id) THEN
      RAISE EXCEPTION 'No mentor record with that id' USING ERRCODE = '22023';
    END IF;
    UPDATE public.mentor_profiles SET
      display_name = v_name,
      display_name_ar = nullif(btrim(coalesce(p_display_name_ar, '')), ''),
      professional_title = nullif(btrim(coalesce(p_professional_title, '')), ''),
      institution = nullif(btrim(coalesce(p_institution, '')), ''),
      institution_ar = nullif(btrim(coalesce(p_institution_ar, '')), ''),
      specialty_id = p_specialty_id,
      bio = nullif(btrim(coalesce(p_bio, '')), ''),
      availability_note = nullif(btrim(coalesce(p_availability_note, '')), ''),
      photo_path = nullif(btrim(coalesce(p_photo_path, '')), ''),
      is_public = coalesce(p_is_public, false),
      profile_status = CASE WHEN profile_status = 'PENDING_REVIEW' THEN 'APPROVED' ELSE profile_status END,
      updated_at = now()
    WHERE profile_id = v_id;
    UPDATE public.profiles SET full_name = coalesce(nullif(btrim(full_name), ''), v_name), updated_at = now()
    WHERE id = v_id;
  END IF;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, metadata)
  VALUES (v_actor, CASE WHEN p_profile_id IS NULL THEN 'MENTOR_PROFILE_CREATED' ELSE 'MENTOR_PROFILE_UPDATED' END,
          'MENTOR_PROFILE', v_id, jsonb_build_object('is_public', coalesce(p_is_public, false)));
  RETURN v_id;
END;
$function$;
REVOKE ALL ON FUNCTION app_private.admin_upsert_mentor(uuid, text, text, text, text, text, uuid, text, text, text, boolean) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_upsert_mentor(uuid, text, text, text, text, text, uuid, text, text, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_upsert_mentor(
  p_profile_id uuid,
  p_display_name text,
  p_display_name_ar text,
  p_professional_title text,
  p_institution text,
  p_institution_ar text,
  p_specialty_id uuid,
  p_bio text,
  p_availability_note text,
  p_photo_path text,
  p_is_public boolean
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT app_private.admin_upsert_mentor(
    p_profile_id, p_display_name, p_display_name_ar, p_professional_title, p_institution,
    p_institution_ar, p_specialty_id, p_bio, p_availability_note, p_photo_path, p_is_public
  );
$function$;
REVOKE ALL ON FUNCTION public.admin_upsert_mentor(uuid, text, text, text, text, text, uuid, text, text, text, boolean) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_upsert_mentor(uuid, text, text, text, text, text, uuid, text, text, text, boolean) TO authenticated;
