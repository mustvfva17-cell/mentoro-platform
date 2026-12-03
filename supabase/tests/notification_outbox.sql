-- Contract for the access-decision notification outbox.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/notification_outbox.sql
-- Rollback-only: nothing is committed.

BEGIN;

CREATE TEMPORARY TABLE outbox_results (
  case_name text, expected text, actual text, ok boolean
) ON COMMIT DROP;

DO $fixture$
DECLARE
  v_admin uuid := gen_random_uuid();
  v_trainee uuid := gen_random_uuid();
  v_specialty uuid := gen_random_uuid();
  v_access uuid := gen_random_uuid();
  v_count int;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_admin, 'outbox-admin@example.invalid'),
    (v_trainee, 'outbox-trainee@example.invalid');

  INSERT INTO public.profiles (id, email, full_name, account_status, verified_at) VALUES
    (v_admin, 'outbox-admin@example.invalid', 'Outbox Admin', 'VERIFIED', now()),
    (v_trainee, 'outbox-trainee@example.invalid', 'Outbox Trainee', 'VERIFIED', now());

  INSERT INTO public.profile_roles (user_id, role) VALUES (v_admin, 'ADMIN'), (v_trainee, 'TRAINEE');

  INSERT INTO public.specialties (id, slug, name_en, name_ar, is_active)
  VALUES (v_specialty, 'outbox-test-specialty', 'Outbox Test', 'تخصص تجريبي', true);

  INSERT INTO public.trainee_specialty_access (id, trainee_profile_id, specialty_id, status)
  VALUES (v_access, v_trainee, v_specialty, 'REQUESTED');

  UPDATE public.trainee_specialty_access
  SET status = 'REJECTED', decided_by = v_admin, decided_at = now(), decision_note = 'test'
  WHERE id = v_access;

  SELECT count(*) INTO v_count FROM public.notification_outbox WHERE recipient_profile_id = v_trainee;
  INSERT INTO outbox_results VALUES (
    'a decision enqueues exactly one message', '1 message', v_count || ' message', v_count = 1);

  -- Re-saving the same status must not enqueue a second message.
  UPDATE public.trainee_specialty_access
  SET decision_note = 'edited note'
  WHERE id = v_access;
  SELECT count(*) INTO v_count FROM public.notification_outbox WHERE recipient_profile_id = v_trainee;
  INSERT INTO outbox_results VALUES (
    'an unchanged decision enqueues nothing', '1 message', v_count || ' message', v_count = 1);

  INSERT INTO outbox_results
  SELECT 'the message carries the decision kind and the trainee name',
         'ACCESS_REJECTED / name present',
         o.kind || ' / ' || CASE WHEN o.body LIKE '%Outbox Trainee%' THEN 'name present' ELSE 'name missing' END,
         o.kind = 'ACCESS_REJECTED' AND o.body LIKE '%Outbox Trainee%' AND o.status = 'PENDING'
  FROM public.notification_outbox o WHERE o.recipient_profile_id = v_trainee;

  PERFORM set_config('test.admin', v_admin::text, false);
  PERFORM set_config('test.trainee', v_trainee::text, false);
END
$fixture$;

-- The trainee cannot read the outbox; an admin can.
DO $visibility$
DECLARE
  v_trainee_count int;
  v_admin_count int;
BEGIN
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.trainee'), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.trainee'), 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_trainee_count FROM public.notification_outbox;
  EXECUTE 'RESET ROLE';

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.admin'), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.admin'), 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_admin_count FROM public.notification_outbox;
  EXECUTE 'RESET ROLE';

  INSERT INTO outbox_results VALUES (
    'only an admin can read the outbox',
    'trainee 0 / admin 1',
    'trainee ' || v_trainee_count || ' / admin ' || v_admin_count,
    v_trainee_count = 0 AND v_admin_count = 1);
END
$visibility$;

SELECT case_name, expected, actual, CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result
FROM outbox_results ORDER BY case_name;

DO $verdict$
BEGIN
  IF EXISTS (SELECT 1 FROM outbox_results WHERE NOT ok) THEN
    RAISE EXCEPTION 'notification outbox: one or more checks failed';
  END IF;
  RAISE NOTICE 'notification_outbox: all checks passed';
END
$verdict$;

ROLLBACK;
