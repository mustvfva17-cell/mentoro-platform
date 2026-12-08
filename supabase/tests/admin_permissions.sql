-- Rollback-only walk of administrator permissions.
-- Run ONLY against a disposable database (mentoro-platform-test, or a local Postgres with the
-- migrations applied). Everything it creates is rolled back.
--
-- What it proves, in order:
--   1. The owner adds an administrator by email with one permission.
--   2. The owner changes that administrator's permissions.
--   3. A non-owner administrator cannot add, change or remove an administrator, and cannot
--      grant themselves anything by writing profile_roles directly.
--   4. The permission gates hold on real admin RPCs: a doctor manager cannot decide a student
--      request, and an approver can.
--   5. Reads follow the same permission, so the refused administrator cannot read the records
--      around the action either.
--   6. The owner account cannot be removed or edited, and a removed administrator loses access.
BEGIN;

-- ---------------------------------------------------------------------------
-- Fixtures: the owner, a second administrator, and a student with a card waiting.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE walk_ids ON COMMIT DROP AS
SELECT
  '00000000-0000-4000-8000-00000000a001'::uuid AS owner_id,
  '00000000-0000-4000-8000-00000000a002'::uuid AS admin_id,
  '00000000-0000-4000-8000-00000000a003'::uuid AS trainee_id,
  '00000000-0000-4000-8000-00000000a004'::uuid AS document_id;

GRANT SELECT ON walk_ids TO authenticated;

INSERT INTO auth.users (id, email, email_confirmed_at)
SELECT owner_id, 'owner@mentoro.test', now() FROM walk_ids
UNION ALL SELECT admin_id, 'colleague@mentoro.test', now() FROM walk_ids
UNION ALL SELECT trainee_id, 'student@mentoro.test', now() FROM walk_ids;

INSERT INTO public.profiles (id, email, full_name, account_status, verified_at)
SELECT owner_id, 'owner@mentoro.test', 'Owner Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT admin_id, 'colleague@mentoro.test', 'Colleague Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT trainee_id, 'student@mentoro.test', 'Student Fixture', 'PENDING_VERIFICATION', NULL FROM walk_ids;

INSERT INTO public.profile_roles (user_id, role)
SELECT owner_id, 'SUPER_ADMIN' FROM walk_ids;

INSERT INTO public.profile_roles (user_id, role)
SELECT trainee_id, 'TRAINEE' FROM walk_ids;

INSERT INTO public.trainee_profiles (profile_id, university_name, year_of_study)
SELECT trainee_id, 'Mansoura University', 4 FROM walk_ids;

INSERT INTO public.verification_documents (id, trainee_profile_id, document_type, status, object_path)
SELECT document_id, trainee_id, 'UNIVERSITY_ID', 'PENDING', 'walk/card.jpg' FROM walk_ids;

-- ---------------------------------------------------------------------------
-- 1. The owner adds an administrator by email.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

SELECT public.admin_add_admin('colleague@mentoro.test', ARRAY['APPROVE_REQUESTS']) AS added;

DO $$
DECLARE
  v_permissions text[];
BEGIN
  SELECT r.permissions INTO v_permissions
  FROM public.profile_roles r
  WHERE r.user_id = (SELECT admin_id FROM walk_ids)
    AND r.role = 'ADMIN' AND r.revoked_at IS NULL;

  IF v_permissions IS DISTINCT FROM ARRAY['APPROVE_REQUESTS']::text[] THEN
    RAISE EXCEPTION 'FAILED step 1: expected [APPROVE_REQUESTS], found %', v_permissions;
  END IF;
  RAISE NOTICE 'PASS step 1: owner added an administrator with APPROVE_REQUESTS only';
END $$;

-- 1b. The two mistakes the page has to explain in Arabic, not in a Postgres sentence.
DO $$
DECLARE
  v_duplicate text := '';
  v_unknown text := '';
BEGIN
  BEGIN
    PERFORM public.admin_add_admin('colleague@mentoro.test', ARRAY['VIEW_REPORTS']);
  EXCEPTION WHEN SQLSTATE 'MR004' THEN v_duplicate := 'MR004';
  END;
  BEGIN
    PERFORM public.admin_add_admin('nobody@mentoro.test', ARRAY['VIEW_REPORTS']);
  EXCEPTION WHEN SQLSTATE 'MR001' THEN v_unknown := 'MR001';
  END;

  IF v_duplicate <> 'MR004' OR v_unknown <> 'MR001' THEN
    RAISE EXCEPTION 'FAILED step 1b: expected MR004 and MR001, got % and %', v_duplicate, v_unknown;
  END IF;
  RAISE NOTICE 'PASS step 1b: a duplicate admin and an unknown email are each refused with their own code';
END $$;

-- ---------------------------------------------------------------------------
-- 2. The owner changes that administrator's permissions.
-- ---------------------------------------------------------------------------
SELECT public.admin_set_admin_permissions((SELECT admin_id FROM walk_ids), ARRAY['MANAGE_DOCTORS']) AS changed;

DO $$
DECLARE
  v_permissions text[];
BEGIN
  SELECT r.permissions INTO v_permissions
  FROM public.profile_roles r
  WHERE r.user_id = (SELECT admin_id FROM walk_ids) AND r.revoked_at IS NULL AND r.role = 'ADMIN';

  IF v_permissions IS DISTINCT FROM ARRAY['MANAGE_DOCTORS']::text[] THEN
    RAISE EXCEPTION 'FAILED step 2: expected [MANAGE_DOCTORS], found %', v_permissions;
  END IF;
  RAISE NOTICE 'PASS step 2: owner changed the permissions to MANAGE_DOCTORS';
END $$;

RESET ROLE;

-- ---------------------------------------------------------------------------
-- 3. A non-owner administrator cannot manage administrators.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT admin_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_refused integer := 0;
  v_sqlstate text;
BEGIN
  BEGIN
    PERFORM public.admin_add_admin('owner@mentoro.test', ARRAY['VIEW_REPORTS']);
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a non-owner administrator added an administrator';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_refused := v_refused + 1;
  END;

  BEGIN
    PERFORM public.admin_set_admin_permissions((SELECT admin_id FROM walk_ids), ARRAY['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS']);
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a non-owner administrator changed permissions';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_refused := v_refused + 1;
  END;

  BEGIN
    PERFORM public.admin_remove_admin((SELECT admin_id FROM walk_ids), 'self removal');
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a non-owner administrator removed an administrator';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_refused := v_refused + 1;
  END;

  BEGIN
    PERFORM public.admin_list_admins();
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a non-owner administrator read the administrator list';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_refused := v_refused + 1;
  END;

  IF v_refused <> 4 THEN
    RAISE EXCEPTION 'FAILED step 3: expected 4 refusals, got %', v_refused;
  END IF;
  RAISE NOTICE 'PASS step 3: adding, changing, removing and listing administrators were all refused (42501)';
END $$;

-- 3b. The same administrator cannot grant themselves more by writing the table directly.
DO $$
DECLARE
  v_rows integer := 0;
  v_permissions text[];
BEGIN
  -- No UPDATE privilege and no UPDATE policy on profile_roles: the statement is refused
  -- outright. Either outcome (an error, or zero rows) means the write did not land.
  BEGIN
    UPDATE public.profile_roles
    SET permissions = ARRAY['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS']
    WHERE user_id = (SELECT admin_id FROM walk_ids);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_rows := 0;
  END;

  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a direct UPDATE changed % permission rows', v_rows;
  END IF;

  SELECT r.permissions INTO v_permissions
  FROM public.profile_roles r
  WHERE r.user_id = (SELECT admin_id FROM walk_ids) AND r.revoked_at IS NULL AND r.role = 'ADMIN';

  IF v_permissions IS DISTINCT FROM ARRAY['MANAGE_DOCTORS']::text[] THEN
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: permissions changed to % through a direct write', v_permissions;
  END IF;
  RAISE NOTICE 'PASS step 3b: a direct write to profile_roles was refused, so nobody can grant themselves more';
END $$;

-- ---------------------------------------------------------------------------
-- 4. The permission gates hold on the real admin RPCs.
-- ---------------------------------------------------------------------------
-- A doctor manager cannot decide a student request.
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_review_trainee_verification(
      (SELECT trainee_id FROM walk_ids), (SELECT document_id FROM walk_ids), 'APPROVE', NULL
    );
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a doctor manager approved a student card';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 4a: approving a student card without APPROVE_REQUESTS was refused (42501)';
  END;
END $$;

-- The doctor manager can do the job they were given: add a doctor.
SELECT public.admin_upsert_mentor(
  NULL, 'Dr Walk Fixture', NULL, 'Consultant', 'Mansoura University Hospital', NULL,
  NULL, NULL, NULL, NULL, false
) IS NOT NULL AS doctor_created;

-- And they can read the doctor list, which their own screen needs.
DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.admin_list_mentors();
  IF v_count < 1 THEN
    RAISE EXCEPTION 'FAILED step 4b: the doctor list came back empty for a doctor manager';
  END IF;
  RAISE NOTICE 'PASS step 4b: a doctor manager created a doctor and read the doctor list';
END $$;

-- Reports belong to VIEW_REPORTS, which this administrator does not have.
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_report_summary();
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a doctor manager read the reports';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 4c: reading reports without VIEW_REPORTS was refused (42501)';
  END;
END $$;

-- Reads follow the permission: no APPROVE_REQUESTS and no VIEW_REPORTS means no student records.
DO $$
DECLARE
  v_documents integer;
  v_trainees integer;
BEGIN
  SELECT count(*) INTO v_documents FROM public.verification_documents
  WHERE trainee_profile_id = (SELECT trainee_id FROM walk_ids);
  SELECT count(*) INTO v_trainees FROM public.trainee_profiles
  WHERE profile_id = (SELECT trainee_id FROM walk_ids);

  IF v_documents <> 0 OR v_trainees <> 0 THEN
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a doctor manager read % cards and % student records', v_documents, v_trainees;
  END IF;
  RAISE NOTICE 'PASS step 4d: student records are not readable without APPROVE_REQUESTS or VIEW_REPORTS';
END $$;

RESET ROLE;

-- ---------------------------------------------------------------------------
-- 5. The owner grants APPROVE_REQUESTS, and the approver can then do the job.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

SELECT public.admin_set_admin_permissions((SELECT admin_id FROM walk_ids), ARRAY['APPROVE_REQUESTS']) AS regranted;

DO $$
DECLARE
  v_documents integer;
BEGIN
  SELECT count(*) INTO v_documents FROM public.verification_documents
  WHERE trainee_profile_id = (SELECT trainee_id FROM walk_ids);
  IF v_documents <> 1 THEN
    RAISE EXCEPTION 'FAILED step 5: the owner could not read the waiting card (saw %)', v_documents;
  END IF;
END $$;

RESET ROLE;

SELECT set_config('request.jwt.claim.sub', (SELECT admin_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

SELECT public.admin_review_trainee_verification(
  (SELECT trainee_id FROM walk_ids), (SELECT document_id FROM walk_ids), 'APPROVE', 'Card matches the account'
) AS approved;

DO $$
DECLARE
  v_status text;
  v_document text;
BEGIN
  SELECT p.account_status INTO v_status FROM public.profiles p WHERE p.id = (SELECT trainee_id FROM walk_ids);
  SELECT d.status INTO v_document FROM public.verification_documents d WHERE d.id = (SELECT document_id FROM walk_ids);

  IF v_status <> 'VERIFIED' OR v_document <> 'APPROVED' THEN
    RAISE EXCEPTION 'FAILED step 5: expected VERIFIED/APPROVED, found %/%', v_status, v_document;
  END IF;
  RAISE NOTICE 'PASS step 5: with APPROVE_REQUESTS the administrator approved the card and the account became VERIFIED';
END $$;

-- ---------------------------------------------------------------------------
-- 6. The owner account is untouchable, and a removed administrator loses access.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_remove_admin((SELECT owner_id FROM walk_ids), 'walk');
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a non-owner administrator removed the owner';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 6a: a non-owner administrator could not remove the owner (42501)';
  END;
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    PERFORM public.admin_remove_admin((SELECT owner_id FROM walk_ids), 'walk');
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: the owner removed their own account';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 6b: the owner cannot remove their own account (42501)';
  END;

  BEGIN
    PERFORM public.admin_set_admin_permissions((SELECT owner_id FROM walk_ids), ARRAY['VIEW_REPORTS']);
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: the owner account permissions were edited';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 6c: the owner account cannot be edited (42501)';
  END;
END $$;

SELECT public.admin_remove_admin((SELECT admin_id FROM walk_ids), 'Walk finished') AS removed;

DO $$
DECLARE
  v_active integer;
BEGIN
  SELECT count(*) INTO v_active FROM public.profile_roles r
  WHERE r.user_id = (SELECT admin_id FROM walk_ids) AND r.revoked_at IS NULL AND r.role = 'ADMIN';
  IF v_active <> 0 THEN
    RAISE EXCEPTION 'FAILED step 6d: the administrator row is still active';
  END IF;
  RAISE NOTICE 'PASS step 6d: the owner removed the administrator and the row is revoked';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', (SELECT admin_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    PERFORM public.admin_review_trainee_verification(
      (SELECT trainee_id FROM walk_ids), (SELECT document_id FROM walk_ids), 'REJECT', NULL
    );
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a removed administrator still decided a request';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 6e: a removed administrator has no access (42501)';
  END;
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_payload jsonb;
  v_admins jsonb;
  v_activity jsonb;
BEGIN
  v_payload := public.admin_list_admins();
  v_admins := v_payload -> 'admins';
  v_activity := v_payload -> 'activity';

  IF jsonb_array_length(v_admins) <> 1 OR NOT (v_admins -> 0 ->> 'is_owner')::boolean THEN
    RAISE EXCEPTION 'FAILED step 6f: expected only the owner, found %', v_admins;
  END IF;
  IF jsonb_array_length(v_admins -> 0 -> 'permissions') <> 4 THEN
    RAISE EXCEPTION 'FAILED step 6f: the owner should hold all four permissions, found %', v_admins -> 0 -> 'permissions';
  END IF;
  -- The page shows a recent-actions list, so the trail has to be there to show.
  IF jsonb_array_length(v_activity) < 3 THEN
    RAISE EXCEPTION 'FAILED step 6f: expected at least 3 audit entries, found %', v_activity;
  END IF;
  RAISE NOTICE 'PASS step 6f: the owner sees one administrator left (themselves, four permissions) and % recent actions', jsonb_array_length(v_activity);

  -- 6g: Verify every row's action is a valid admin action
  FOR i IN 0 .. jsonb_array_length(v_activity) - 1 LOOP
    IF NOT (v_activity -> i ->> 'action') IN ('ADMIN_GRANTED', 'ADMIN_PERMISSIONS_CHANGED', 'ADMIN_REVOKED') THEN
      RAISE EXCEPTION 'FAILED step 6g: invalid action % at index %', v_activity -> i ->> 'action', i;
    END IF;
  END LOOP;
  RAISE NOTICE 'PASS step 6g: all audit entries have valid admin actions';

  -- 6h: Verify the top 3 rows are ordered newest-first as REVOKED, CHANGED, GRANTED
  IF v_activity -> 0 ->> 'action' <> 'ADMIN_REVOKED' THEN
    RAISE EXCEPTION 'FAILED step 6h: newest action should be ADMIN_REVOKED, found %', v_activity -> 0 ->> 'action';
  END IF;
  IF v_activity -> 1 ->> 'action' <> 'ADMIN_PERMISSIONS_CHANGED' THEN
    RAISE EXCEPTION 'FAILED step 6h: second newest action should be ADMIN_PERMISSIONS_CHANGED, found %', v_activity -> 1 ->> 'action';
  END IF;
  IF v_activity -> 2 ->> 'action' <> 'ADMIN_GRANTED' THEN
    RAISE EXCEPTION 'FAILED step 6h: third newest action should be ADMIN_GRANTED, found %', v_activity -> 2 ->> 'action';
  END IF;
  RAISE NOTICE 'PASS step 6h: audit trail is ordered newest-first (REVOKED, CHANGED, GRANTED)';

  -- 6i: Verify actor and target are not placeholders and top 3 share the same target
  FOR i IN 0 .. jsonb_array_length(v_activity) - 1 LOOP
    IF v_activity -> i ->> 'actor' = '—' THEN
      RAISE EXCEPTION 'FAILED step 6i: actor is placeholder at index %', i;
    END IF;
    IF v_activity -> i ->> 'target' = '—' THEN
      RAISE EXCEPTION 'FAILED step 6i: target is placeholder at index %', i;
    END IF;
  END LOOP;
  IF v_activity -> 0 ->> 'target' <> v_activity -> 1 ->> 'target' OR v_activity -> 1 ->> 'target' <> v_activity -> 2 ->> 'target' THEN
    RAISE EXCEPTION 'FAILED step 6i: top 3 rows do not share the same target: %, %, %', v_activity -> 0 ->> 'target', v_activity -> 1 ->> 'target', v_activity -> 2 ->> 'target';
  END IF;
  RAISE NOTICE 'PASS step 6i: all actors and targets are valid and the top 3 rows reference the same administrator';

  -- 6j: Verify the trail holds only successful changes
  SELECT count(*) INTO v_success_count FROM public.audit_logs WHERE action IN ('ADMIN_GRANTED', 'ADMIN_PERMISSIONS_CHANGED', 'ADMIN_REVOKED') AND outcome = 'SUCCESS';
  IF v_success_count <> jsonb_array_length(v_activity) THEN
    RAISE EXCEPTION 'FAILED step 6j: expected % successful audit entries, found %', jsonb_array_length(v_activity), v_success_count;
  END IF;
  RAISE NOTICE 'PASS step 6j: audit trail contains only successful changes (% entries)', jsonb_array_length(v_activity);
END $;

RESET ROLE;

ROLLBACK;
