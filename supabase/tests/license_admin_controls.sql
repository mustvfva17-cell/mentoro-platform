-- Rollback-only behaviour test for 20261129120000_license_admin_controls.sql.
-- Run ONLY on mentoro-platform-test or another disposable database (it needs one existing active administrator).
BEGIN;

DO $test$
DECLARE
  v_admin uuid;
  v_user uuid := gen_random_uuid();
  v_license uuid;
  v_result jsonb;
  v_old_hash text := repeat('a', 64);
  v_new_hash text := repeat('b', 64);
BEGIN
  SELECT r.user_id INTO v_admin FROM public.profile_roles r
  WHERE r.role IN ('ADMIN','SUPER_ADMIN') AND r.revoked_at IS NULL LIMIT 1;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'needs an active administrator'; END IF;

  INSERT INTO public.logbook_licenses (license_hash, license_hint, trainee_label, trainee_email, specialty_slug, issued_by)
  VALUES (v_old_hash, 'TESTHINT', 'Test trainee', 'delete-me-test@example.com', 'general-surgery', v_admin)
  RETURNING id INTO v_license;

  v_result := public.set_mentoro_license_device_limit(v_license, 3, v_admin, 'test raise');
  IF NOT (v_result->>'ok')::boolean THEN RAISE EXCEPTION 'device limit raise failed: %', v_result; END IF;
  BEGIN
    PERFORM public.set_mentoro_license_device_limit(v_license, 11, v_admin, 'test too high');
    RAISE EXCEPTION 'limit 11 must be refused';
  EXCEPTION WHEN sqlstate '22023' THEN NULL; END;

  v_result := public.reissue_mentoro_license_key(v_license, v_new_hash, 'NEWHINT1', NULL, v_admin, 'test reissue');
  IF NOT (v_result->>'ok')::boolean THEN RAISE EXCEPTION 'reissue failed: %', v_result; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.logbook_licenses WHERE id = v_license AND license_hash = v_new_hash) THEN
    RAISE EXCEPTION 'reissue did not replace the hash';
  END IF;

  -- A plain user with no records can be deleted, only with the matching email, and their license is revoked.
  INSERT INTO auth.users (id, email) VALUES (v_user, 'delete-me-test@example.com');
  INSERT INTO public.profiles (id, email, full_name) VALUES (v_user, 'delete-me-test@example.com', 'Delete Me');
  v_result := public.admin_delete_user(v_user, v_admin, 'wrong@example.com', 'test wrong email');
  IF v_result->>'error' <> 'confirmation_mismatch' THEN RAISE EXCEPTION 'expected mismatch: %', v_result; END IF;
  v_result := public.admin_delete_user(v_admin, v_admin, 'x', 'test self');
  IF v_result->>'error' <> 'cannot_delete_self' THEN RAISE EXCEPTION 'expected self refusal: %', v_result; END IF;
  v_result := public.admin_delete_user(v_user, v_admin, 'DELETE-ME-test@example.com', 'test delete');
  IF NOT (v_result->>'ok')::boolean THEN RAISE EXCEPTION 'delete failed: %', v_result; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user) OR EXISTS (SELECT 1 FROM auth.users WHERE id = v_user) THEN
    RAISE EXCEPTION 'user still exists';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.logbook_licenses WHERE id = v_license AND status = 'REVOKED') THEN
    RAISE EXCEPTION 'license not revoked';
  END IF;
  IF (SELECT count(*) FROM public.logbook_license_audit
      WHERE actor_profile_id = v_admin AND event_type IN ('DEVICE_LIMIT_CHANGED','KEY_REISSUED','USER_DELETED')
        AND occurred_at >= now() - interval '1 minute') < 3 THEN
    RAISE EXCEPTION 'audit rows missing';
  END IF;
  RAISE NOTICE 'license_admin_controls: all checks passed';
END
$test$;

ROLLBACK;
