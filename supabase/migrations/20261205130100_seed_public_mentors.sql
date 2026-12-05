-- The two doctors Mustafa named for the public doctors page, listed as approved and
-- public so the page has something true to show before any training offering exists.
--
-- Neither doctor has signed up, so each gets a placeholder identity: an auth row with no
-- email, no password and no confirmation, which cannot sign in. Their names are written
-- exactly as Mustafa wrote them, in both languages. Professional title, bio, photo and the
-- availability line are deliberately left empty: nothing about either doctor is invented
-- here, and the admin screen fills those in when he confirms them.
--
-- Idempotent: re-running adds nothing, and never overwrites an edit made in the portal.

DO $seed$
DECLARE
  v_mandour uuid := 'b1a7c0de-0001-4a11-8c1a-6d0e00000001';
  v_elhosy  uuid := 'b1a7c0de-0002-4a11-8c1a-6d0e00000002';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.mentor_profiles mp WHERE mp.profile_id = v_mandour) THEN
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    VALUES (v_mandour, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, NULL, NULL, now(), now())
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.profiles (id, email, full_name, account_status)
    VALUES (v_mandour, NULL, 'Dr Ibrahim Mandour', 'PENDING_VERIFICATION')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.profile_roles (user_id, role) VALUES (v_mandour, 'MENTOR')
    ON CONFLICT DO NOTHING;
    INSERT INTO public.mentor_profiles (
      profile_id, display_name, display_name_ar, specialty_id, profile_status, is_public
    ) VALUES (
      v_mandour, 'Dr Ibrahim Mandour', 'د. إبراهيم مندور',
      (SELECT s.id FROM public.specialties s WHERE s.slug = 'orthopedics'), 'APPROVED', true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.mentor_profiles mp WHERE mp.profile_id = v_elhosy) THEN
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
    VALUES (v_elhosy, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', NULL, NULL, NULL, now(), now())
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.profiles (id, email, full_name, account_status)
    VALUES (v_elhosy, NULL, 'Dr Abdel Moneim El-Hosy', 'PENDING_VERIFICATION')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.profile_roles (user_id, role) VALUES (v_elhosy, 'MENTOR')
    ON CONFLICT DO NOTHING;
    INSERT INTO public.mentor_profiles (
      profile_id, display_name, display_name_ar, institution, institution_ar, specialty_id, profile_status, is_public
    ) VALUES (
      v_elhosy, 'Dr Abdel Moneim El-Hosy', 'د. عبد المنعم الحصي',
      'Royal Eye Center', 'المركز الملكي',
      (SELECT s.id FROM public.specialties s WHERE s.slug = 'ophthalmology-student'), 'APPROVED', true
    );
  END IF;
END;
$seed$;
