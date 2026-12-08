-- Rollback-only walk of the intake, ranking and waiting list.
-- Run ONLY against a disposable database with the migrations applied. Everything is rolled back.
--
-- What it proves, in order:
--   1. Anyone can apply without an account, and applications are ranked by arrival.
--   2. The same email cannot hold two live applications in one specialty.
--   3. Capacity is per mentor; accepting past capacity overflows into a numbered waiting list.
--   4. The owner can reorder by hand and the new order sticks.
--   5. A freed seat offers the next in line for 48 hours.
--   6. A lapsed offer expires and passes down the list.
--   7. An applicant sees their own status through their token, and never a mentor name.
--   8. A signed-in user with no permission cannot read the queue or move it.
BEGIN;

-- ---------------------------------------------------------------------------
-- Fixtures: the owner, a mentor with one seat, a specialty, and a bystander.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE walk_ids ON COMMIT DROP AS
SELECT
  '00000000-0000-4000-8000-00000000b001'::uuid AS owner_id,
  '00000000-0000-4000-8000-00000000b002'::uuid AS mentor_id,
  '00000000-0000-4000-8000-00000000b003'::uuid AS bystander_id,
  '00000000-0000-4000-8000-00000000b004'::uuid AS specialty_id;

GRANT SELECT ON walk_ids TO authenticated, anon;

INSERT INTO auth.users (id, email, email_confirmed_at)
SELECT owner_id, 'owner@mentoro.test', now() FROM walk_ids
UNION ALL SELECT mentor_id, 'mentor@mentoro.test', now() FROM walk_ids
UNION ALL SELECT bystander_id, 'bystander@mentoro.test', now() FROM walk_ids;

INSERT INTO public.profiles (id, email, full_name, account_status, verified_at)
SELECT owner_id, 'owner@mentoro.test', 'Owner Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT mentor_id, 'mentor@mentoro.test', 'Mentor Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT bystander_id, 'bystander@mentoro.test', 'Bystander Fixture', 'VERIFIED', now() FROM walk_ids;

INSERT INTO public.profile_roles (user_id, role) SELECT owner_id, 'SUPER_ADMIN' FROM walk_ids;
INSERT INTO public.profile_roles (user_id, role) SELECT mentor_id, 'MENTOR' FROM walk_ids;

INSERT INTO public.mentor_profiles (profile_id, display_name, profile_status, is_public)
SELECT mentor_id, 'Mentor Fixture', 'APPROVED', true FROM walk_ids;

INSERT INTO public.specialties (slug, name_en, name_ar)
VALUES ('intake-walk', 'Walk Specialty', 'تخصص التجربة');
UPDATE walk_ids SET specialty_id = (SELECT id FROM public.specialties WHERE slug = 'intake-walk');

-- ---------------------------------------------------------------------------
-- 1. Applications arrive from anyone, ranked by arrival.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
SELECT public.admin_set_mentor_capacity(
  (SELECT mentor_id FROM walk_ids), (SELECT specialty_id FROM walk_ids), 1
) AS capacity_set;
RESET ROLE;

CREATE TEMP TABLE walk_out (label text, payload jsonb) ON COMMIT DROP;
GRANT INSERT, SELECT ON walk_out TO anon, authenticated;

SET LOCAL ROLE anon;
INSERT INTO walk_out SELECT 'first', public.submit_intake_application('First Applicant', 'first@applicant.test', '+201000000001', 'intake-walk', 'first in');
INSERT INTO walk_out SELECT 'second', public.submit_intake_application('Second Applicant', 'second@applicant.test', NULL, 'intake-walk', NULL);
INSERT INTO walk_out SELECT 'third', public.submit_intake_application('Third Applicant', 'third@applicant.test', NULL, 'intake-walk', NULL);
RESET ROLE;

DO $$
DECLARE
  v_rows text;
BEGIN
  SELECT string_agg(a.full_name || '#' || a.rank_position, ', ' ORDER BY a.rank_position) INTO v_rows
  FROM public.intake_applications a
  WHERE a.specialty_id = (SELECT specialty_id FROM walk_ids);

  IF v_rows <> 'First Applicant#1, Second Applicant#2, Third Applicant#3' THEN
    RAISE EXCEPTION 'FAILED step 1: expected arrival order, found %', v_rows;
  END IF;
  RAISE NOTICE 'PASS step 1: three applications ranked by arrival, first status %',
    (SELECT payload ->> 'status' FROM walk_out WHERE label = 'first');
END $$;

SELECT id AS first_id FROM public.intake_applications WHERE email = 'first@applicant.test' \gset
SELECT id AS second_id FROM public.intake_applications WHERE email = 'second@applicant.test' \gset
SELECT id AS third_id FROM public.intake_applications WHERE email = 'third@applicant.test' \gset

-- The same ids, readable from inside the role-scoped blocks below (psql variables do not reach
-- into a dollar-quoted body).
CREATE TEMP TABLE walk_app_ids (label text PRIMARY KEY, id uuid) ON COMMIT DROP;
INSERT INTO walk_app_ids VALUES ('first', :'first_id'::uuid), ('second', :'second_id'::uuid), ('third', :'third_id'::uuid);
GRANT SELECT ON walk_app_ids TO authenticated, anon;

-- ---------------------------------------------------------------------------
-- 2. One live application per email per specialty.
-- ---------------------------------------------------------------------------
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.submit_intake_application('First Again', 'first@applicant.test', NULL, 'intake-walk', NULL);
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a duplicate application was accepted';
  EXCEPTION WHEN SQLSTATE 'MR008' THEN
    RAISE NOTICE 'PASS step 2: the same email cannot apply twice for one specialty (MR008)';
  END;
END $$;
RESET ROLE;

-- ---------------------------------------------------------------------------
-- 3. Capacity is per mentor; accepting past it overflows into the waiting list.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

SELECT public.admin_decide_application(
  :'first_id'::uuid, 'ACCEPT'
) AS accepted_first;
RESET ROLE;

DO $$
DECLARE
  v_status text;
  v_mentor uuid;
BEGIN
  SELECT status, mentor_profile_id INTO v_status, v_mentor
  FROM public.intake_applications WHERE email = 'first@applicant.test';
  IF v_status <> 'ACCEPTED' OR v_mentor <> (SELECT mentor_id FROM walk_ids) THEN
    RAISE EXCEPTION 'FAILED step 3: expected ACCEPTED with the mentor, found % / %', v_status, v_mentor;
  END IF;
  RAISE NOTICE 'PASS step 3a: the first applicant was accepted into the one free seat';
END $$;

SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
SELECT public.admin_decide_application(
  :'second_id'::uuid, 'ACCEPT'
) AS accepted_second_overflowed;
RESET ROLE;

DO $$
DECLARE
  v_status text;
  v_position integer;
BEGIN
  SELECT status INTO v_status FROM public.intake_applications WHERE email = 'second@applicant.test';
  v_position := app_private.intake_waiting_position(
    (SELECT id FROM walk_app_ids WHERE label = 'second')
  );
  IF v_status <> 'WAITING' OR v_position <> 1 THEN
    RAISE EXCEPTION 'FAILED step 3b: expected WAITING at position 1, found % / %', v_status, v_position;
  END IF;
  RAISE NOTICE 'PASS step 3b: the mentor was full, so the second applicant waits at position 1';
END $$;

SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

-- ---------------------------------------------------------------------------
-- 4. The owner can reorder by hand, and the order sticks.
-- ---------------------------------------------------------------------------
SELECT public.admin_move_application(
  :'third_id'::uuid, 'up'
) AS moved;
RESET ROLE;

DO $$
DECLARE
  v_order text;
BEGIN
  SELECT string_agg(email, ', ' ORDER BY rank_position) INTO v_order
  FROM public.intake_applications WHERE specialty_id = (SELECT specialty_id FROM walk_ids);
  IF v_order <> 'first@applicant.test, third@applicant.test, second@applicant.test' THEN
    RAISE EXCEPTION 'FAILED step 4: expected third moved above second, found %', v_order;
  END IF;
  RAISE NOTICE 'PASS step 4: the owner moved the third applicant up and the order persisted';
END $$;

SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

-- ---------------------------------------------------------------------------
-- 4b. The owner can also put a row at an exact position in one action.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
SELECT public.admin_set_application_rank(:'third_id'::uuid, 1) AS ranked;
RESET ROLE;

DO $$
DECLARE
  v_order text;
BEGIN
  SELECT string_agg(email, ', ' ORDER BY rank_position) INTO v_order
  FROM public.intake_applications WHERE specialty_id = (SELECT specialty_id FROM walk_ids);
  IF v_order <> 'third@applicant.test, first@applicant.test, second@applicant.test' THEN
    RAISE EXCEPTION 'FAILED step 4b: expected third moved to position 1, found %', v_order;
  END IF;
  RAISE NOTICE 'PASS step 4b: the owner put the third applicant at position 1 in one action';
END $$;

-- ---------------------------------------------------------------------------
-- 5. A freed seat offers the next in line for 48 hours.
-- ---------------------------------------------------------------------------
SELECT public.admin_decide_application(
  :'first_id'::uuid, 'DECLINE'
) AS declined_first;
RESET ROLE;

DO $$
DECLARE
  v_row public.intake_applications%ROWTYPE;
  v_hours numeric;
BEGIN
  SELECT * INTO v_row FROM public.intake_applications WHERE email = 'third@applicant.test';
  IF v_row.status <> 'OFFERED' THEN
    RAISE EXCEPTION 'FAILED step 5: expected the next in line to be OFFERED, found %', v_row.status;
  END IF;
  v_hours := extract(epoch FROM (v_row.offer_expires_at - v_row.offered_at)) / 3600;
  IF round(v_hours) <> 48 THEN
    RAISE EXCEPTION 'FAILED step 5: expected a 48 hour offer, found % hours', v_hours;
  END IF;
  RAISE NOTICE 'PASS step 5: the freed seat offered the next in line for 48 hours';
END $$;

-- ---------------------------------------------------------------------------
-- 6. A lapsed offer expires and passes down the list.
-- ---------------------------------------------------------------------------
UPDATE public.intake_applications
SET offer_expires_at = now() - interval '1 minute'
WHERE email = 'third@applicant.test';

SELECT public.intake_status((SELECT status_token FROM public.intake_applications WHERE email = 'third@applicant.test')) AS lapsed;

DO $$
DECLARE
  v_third text;
  v_second text;
BEGIN
  SELECT status INTO v_third FROM public.intake_applications WHERE email = 'third@applicant.test';
  SELECT status INTO v_second FROM public.intake_applications WHERE email = 'second@applicant.test';
  IF v_third <> 'EXPIRED' THEN
    RAISE EXCEPTION 'FAILED step 6: expected the lapsed offer to expire, found %', v_third;
  END IF;
  IF v_second <> 'OFFERED' THEN
    RAISE EXCEPTION 'FAILED step 6: expected the offer to pass to the next applicant, found %', v_second;
  END IF;
  RAISE NOTICE 'PASS step 6: the lapsed offer expired and passed to the next applicant';
END $$;

RESET ROLE;

-- ---------------------------------------------------------------------------
-- 7. The applicant sees their own status and no mentor name.
-- ---------------------------------------------------------------------------
SELECT status_token AS second_token FROM public.intake_applications WHERE email = 'second@applicant.test' \gset

SET LOCAL ROLE anon;
INSERT INTO walk_out SELECT 'status', public.intake_status(:'second_token');
RESET ROLE;

DO $$
DECLARE
  v_payload jsonb;
BEGIN
  SELECT payload INTO v_payload FROM walk_out WHERE label = 'status';

  IF v_payload ->> 'status' <> 'OFFERED' THEN
    RAISE EXCEPTION 'FAILED step 7: expected the applicant to see OFFERED, found %', v_payload ->> 'status';
  END IF;
  IF v_payload ? 'mentor' OR v_payload::text ILIKE '%Mentor Fixture%' THEN
    RAISE EXCEPTION 'FAILED step 7: the applicant status leaked a mentor name: %', v_payload;
  END IF;
  IF (v_payload ->> 'position')::integer <> 1 THEN
    RAISE EXCEPTION 'FAILED step 7: expected position 1, found %', v_payload;
  END IF;
  RAISE NOTICE 'PASS step 7: the applicant reads OFFERED at position 1 and no mentor name';
END $$;

-- ---------------------------------------------------------------------------
-- 8. A signed-in user with no permission cannot read or move the queue.
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', (SELECT bystander_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    PERFORM public.admin_list_applications();
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a bystander read the queue';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 8a: a signed-in user without the permission cannot read the queue (42501)';
  END;

  BEGIN
    PERFORM public.admin_move_application(
      (SELECT id FROM walk_app_ids WHERE label = 'second'), 'up'
    );
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a bystander moved the queue';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'PASS step 8b: a signed-in user without the permission cannot reorder (42501)';
  END;

  BEGIN
    PERFORM count(*) FROM public.intake_applications;
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a bystander read the table directly';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS step 8c: the table itself is closed to signed-in users';
  END;
END $$;

RESET ROLE;

ROLLBACK;
