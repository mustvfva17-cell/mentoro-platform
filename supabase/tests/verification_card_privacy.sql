-- Rollback-only privacy check for the trainee verification card: the metadata row
-- and the stored ID image behind it.
-- Run against a database that already has every migration applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/verification_card_privacy.sql
-- Nothing is committed: the script runs in a transaction that ends in ROLLBACK.
--
-- Covers four actors: the submitting trainee, an authorized reviewer (ADMIN), an
-- unrelated signed-in student, and a signed-out client.

BEGIN;

CREATE TEMPORARY TABLE privacy_results (
  case_name text,
  expected text,
  actual text,
  ok boolean
) ON COMMIT DROP;
GRANT INSERT, SELECT ON privacy_results TO authenticated, anon;

DO $fixture$
DECLARE
  v_admin uuid := gen_random_uuid();
  v_trainee uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_path text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_admin, 'card-admin@example.invalid'),
    (v_trainee, 'card-trainee@example.invalid'),
    (v_other, 'card-other@example.invalid');

  INSERT INTO public.profiles (id, email, full_name, account_status, verified_at) VALUES
    (v_admin, 'card-admin@example.invalid', 'Card Admin', 'VERIFIED', now()),
    (v_trainee, 'card-trainee@example.invalid', 'Card Trainee', 'VERIFIED', now()),
    (v_other, 'card-other@example.invalid', 'Card Other', 'VERIFIED', now());

  INSERT INTO public.profile_roles (user_id, role) VALUES
    (v_admin, 'ADMIN'),
    (v_trainee, 'TRAINEE'),
    (v_other, 'TRAINEE');

  INSERT INTO public.trainee_profiles (profile_id, university_name, faculty_name, year_of_study) VALUES
    (v_trainee, 'Mansoura', 'Medicine', 5),
    (v_other, 'Tanta', 'Medicine', 4);

  v_path := v_trainee::text || '/university-id.png';

  INSERT INTO public.verification_documents (trainee_profile_id, bucket_id, object_path, document_type, status)
  VALUES (v_trainee, 'trainee-verification', v_path, 'UNIVERSITY_ID', 'PENDING');

  INSERT INTO storage.objects (bucket_id, name, owner)
  VALUES ('trainee-verification', v_path, v_trainee);

  PERFORM set_config('test.admin', v_admin::text, false);
  PERFORM set_config('test.trainee', v_trainee::text, false);
  PERFORM set_config('test.other', v_other::text, false);
  PERFORM set_config('test.path', v_path, false);
END
$fixture$;

-- Probe one actor: how many verification rows and how many stored objects it can read.
CREATE FUNCTION pg_temp.probe_card(
  p_role text, p_sub text, p_case text, p_expect_docs int, p_expect_objs int
) RETURNS void
LANGUAGE plpgsql
AS $probe$
DECLARE
  v_docs int;
  v_objs int;
  v_docs_label text;
  v_objs_label text;
BEGIN
  EXECUTE format('SET LOCAL ROLE %I', p_role);
  -- Supabase reads the JSON claims; the local replay scaffolding reads the single
  -- legacy claim. Set both so the same script means the same thing in each.
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', p_role, true);
  PERFORM set_config(
    'request.jwt.claims',
    CASE WHEN p_sub IS NULL THEN '{}' ELSE json_build_object('sub', p_sub, 'role', p_role)::text END,
    true
  );
  -- A missing table privilege is also "no access": record it as denied, not as an error.
  -- Counts are scoped to this run's synthetic card, so the check means the same thing
  -- on an empty database and on one that already holds real verification documents.
  BEGIN
    EXECUTE 'SELECT count(*) FROM public.verification_documents WHERE trainee_profile_id = $1'
      INTO v_docs USING current_setting('test.trainee')::uuid;
  EXCEPTION WHEN insufficient_privilege THEN
    v_docs := 0;
    v_docs_label := 'denied';
  END;
  BEGIN
    EXECUTE 'SELECT count(*) FROM storage.objects WHERE name = $1'
      INTO v_objs USING current_setting('test.path');
  EXCEPTION WHEN insufficient_privilege THEN
    v_objs := 0;
    v_objs_label := 'denied';
  END;
  EXECUTE 'RESET ROLE';
  INSERT INTO privacy_results VALUES (
    p_case,
    p_expect_docs || ' metadata / ' || p_expect_objs || ' images',
    coalesce(v_docs_label, v_docs::text) || ' metadata / ' || coalesce(v_objs_label, v_objs::text) || ' images',
    v_docs = p_expect_docs AND v_objs = p_expect_objs
  );
END
$probe$;

-- 1. The submitting trainee sees their own card.
SELECT pg_temp.probe_card('authenticated', current_setting('test.trainee'), 'trainee reads own card', 1, 1);

-- 2. An authorized reviewer (the admin role that approves trainees) sees what it needs.
SELECT pg_temp.probe_card('authenticated', current_setting('test.admin'), 'admin reviewer reads the card', 1, 1);

-- 3. An unrelated signed-in student reads neither the metadata nor the stored image.
SELECT pg_temp.probe_card('authenticated', current_setting('test.other'), 'unrelated student reads nothing', 0, 0);

-- 4. A signed-out client reads neither.
SELECT pg_temp.probe_card('anon', NULL, 'signed-out client reads nothing', 0, 0);

-- 3b. Storage signs a URL only for a caller that can read the object row, so the
-- object's visibility is the prerequisite the viewer depends on.
CREATE FUNCTION pg_temp.probe_object(
  p_role text, p_sub text, p_case text, p_expect int
) RETURNS void
LANGUAGE plpgsql
AS $probe_object$
DECLARE
  v_count int;
BEGIN
  EXECUTE format('SET LOCAL ROLE %I', p_role);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', p_role, true);
  EXECUTE 'SELECT count(*) FROM storage.objects WHERE name = current_setting(''test.path'')' INTO v_count;
  EXECUTE 'RESET ROLE';
  INSERT INTO privacy_results VALUES (
    p_case,
    p_expect || ' signable object row',
    v_count || ' signable object row',
    v_count = p_expect
  );
END
$probe_object$;

SELECT pg_temp.probe_object('authenticated', current_setting('test.admin'), 'admin can sign a URL for the card image', 1);
SELECT pg_temp.probe_object('authenticated', current_setting('test.other'), 'unrelated student cannot sign a URL for another user image', 0);

-- 5. The bucket itself stays non-public, and the objects table enforces row security.
DO $bucket$
DECLARE
  v_public boolean;
  v_rls boolean;
BEGIN
  SELECT b.public INTO v_public FROM storage.buckets b WHERE b.id = 'trainee-verification';
  SELECT c.relrowsecurity INTO v_rls FROM pg_class c WHERE c.oid = 'storage.objects'::regclass;
  INSERT INTO privacy_results VALUES (
    'verification bucket is private and row-secured',
    'not public / row security on',
    coalesce(v_public::text, 'missing') || ' public / row security ' || coalesce(v_rls::text, 'missing'),
    v_public IS FALSE AND v_rls IS TRUE
  );
END
$bucket$;

-- 6. Uploads: a trainee can put a file in their own folder, and nobody can put a
-- file in someone else's folder, whatever the file is called.
DO $upload$
DECLARE
  v_own int := 0;
  v_other_allowed boolean := true;
BEGIN
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.trainee'), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.trainee'), 'role', 'authenticated')::text, true);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('trainee-verification', current_setting('test.trainee') || '/second-upload.png',
            current_setting('test.trainee')::uuid);
    GET DIAGNOSTICS v_own = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_own := 0;
  END;
  EXECUTE 'RESET ROLE';

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.other'), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.other'), 'role', 'authenticated')::text, true);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('trainee-verification', current_setting('test.trainee') || '/stolen.png',
            current_setting('test.other')::uuid);
  EXCEPTION WHEN insufficient_privilege THEN
    v_other_allowed := false;
  END;
  EXECUTE 'RESET ROLE';

  INSERT INTO privacy_results VALUES (
    'trainee uploads into own folder only',
    'own 1 / other denied',
    'own ' || v_own || ' / other ' || CASE WHEN v_other_allowed THEN 'allowed' ELSE 'denied' END,
    v_own = 1 AND NOT v_other_allowed
  );
END
$upload$;

-- 7. Registering the uploaded card: the caller's own object becomes a PENDING row,
-- and another trainee cannot register a path in someone else's folder.
DO $register$
DECLARE
  v_own_id uuid;
  v_own_status text;
  v_stolen_denied boolean := false;
BEGIN
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.trainee'), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.trainee'), 'role', 'authenticated')::text, true);
  v_own_id := public.register_my_verification_document(
    current_setting('test.trainee') || '/second-upload.png', 'UNIVERSITY_ID');
  SELECT d.status INTO v_own_status FROM public.verification_documents d WHERE d.id = v_own_id;
  EXECUTE 'RESET ROLE';

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.other'), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.other'), 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.register_my_verification_document(current_setting('test.path'), 'UNIVERSITY_ID');
  EXCEPTION WHEN insufficient_privilege OR no_data_found THEN
    v_stolen_denied := true;
  END;
  EXECUTE 'RESET ROLE';

  INSERT INTO privacy_results VALUES (
    'trainee registers own upload as PENDING only',
    'own PENDING / other denied',
    'own ' || coalesce(v_own_status, 'missing') || ' / other ' || CASE WHEN v_stolen_denied THEN 'denied' ELSE 'allowed' END,
    v_own_status = 'PENDING' AND v_stolen_denied
  );
END
$register$;

SELECT case_name, expected, actual, CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result
FROM privacy_results
ORDER BY case_name;

DO $verdict$
BEGIN
  IF EXISTS (SELECT 1 FROM privacy_results WHERE NOT ok) THEN
    RAISE EXCEPTION 'verification card privacy: one or more checks failed';
  END IF;
  RAISE NOTICE 'verification_card_privacy: all checks passed';
END
$verdict$;

ROLLBACK;
