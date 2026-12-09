-- Rollback-only walk of the intake, ranking and waiting list.
-- Run ONLY against a disposable database with the migrations applied. Everything is rolled back.
--
-- What it proves, in order:
--   1. A signed-in trainee applies, and applications are ranked by arrival.
--   2. The same account cannot hold two live applications in one specialty.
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
  '00000000-0000-4000-8000-00000000b004'::uuid AS specialty_id,
  '00000000-0000-4000-8000-00000000b005'::uuid AS first_id,
  '00000000-0000-4000-8000-00000000b006'::uuid AS second_id,
  '00000000-0000-4000-8000-00000000b007'::uuid AS third_id;

GRANT SELECT ON walk_ids TO authenticated, anon;

INSERT INTO auth.users (id, email, email_confirmed_at)
SELECT owner_id, 'owner@mentoro.test', now() FROM walk_ids
UNION ALL SELECT mentor_id, 'mentor@mentoro.test', now() FROM walk_ids
UNION ALL SELECT bystander_id, 'bystander@mentoro.test', now() FROM walk_ids
UNION ALL SELECT first_id, 'first@applicant.test', now() FROM walk_ids
UNION ALL SELECT second_id, 'second@applicant.test', now() FROM walk_ids
UNION ALL SELECT third_id, 'third@applicant.test', now() FROM walk_ids;

INSERT INTO public.profiles (id, email, full_name, account_status, verified_at)
SELECT owner_id, 'owner@mentoro.test', 'Owner Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT mentor_id, 'mentor@mentoro.test', 'Mentor Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT bystander_id, 'bystander@mentoro.test', 'Bystander Fixture', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT first_id, 'first@applicant.test', 'First Applicant', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT second_id, 'second@applicant.test', 'Second Applicant', 'VERIFIED', now() FROM walk_ids
UNION ALL SELECT third_id, 'third@applicant.test', 'Third Applicant', 'VERIFIED', now() FROM walk_ids;

INSERT INTO public.profile_roles (user_id, role)
SELECT first_id, 'TRAINEE' FROM walk_ids
UNION ALL SELECT second_id, 'TRAINEE' FROM walk_ids
UNION ALL SELECT third_id, 'TRAINEE' FROM walk_ids;

INSERT INTO public.trainee_profiles (profile_id, university_name, year_of_study, contact_phone)
SELECT first_id, 'Walk University', 5, '01000000001' FROM walk_ids
UNION ALL SELECT second_id, 'Walk University', 6, NULL FROM walk_ids
UNION ALL SELECT third_id, 'Walk University', 4, NULL FROM walk_ids;

INSERT INTO public.profile_roles (user_id, role) SELECT owner_id, 'SUPER_ADMIN' FROM walk_ids;
INSERT INTO public.profile_roles (user_id, role) SELECT mentor_id, 'MENTOR' FROM walk_ids;

INSERT INTO public.mentor_profiles (profile_id, display_name, profile_status, is_public)
SELECT mentor_id, 'Mentor Fixture', 'APPROVED', true FROM walk_ids;

INSERT INTO public.specialties (slug, name_en, name_ar)
VALUES ('intake-walk', 'Walk Specialty', 'تخصص التجربة');
UPDATE walk_ids SET specialty_id = (SELECT id FROM public.specialties WHERE slug = 'intake-walk');

-- Accepting in the queue runs the same approval transaction the old screen ran, and that
-- transaction refuses to enrol anyone into a specialty with no published logbook.
INSERT INTO public.logbook_templates (specialty_id, slug, title, is_active)
SELECT specialty_id, 'intake-walk-template', 'Walk Template', true FROM walk_ids;

INSERT INTO public.logbook_template_versions (
  template_id, version_number, status, is_assignable, schema_definition, template_definition,
  source_notes, published_at
)
SELECT t.id, 1, 'PUBLISHED', true,
       '{"fields":[{"key":"cases","label":"Cases","type":"number"}]}'::jsonb,
       jsonb_build_object(
         'renderer', 'HTML',
         'html_path', '/logbooks/general-surgery/index.html',
         'sections', jsonb_build_array('Cases')
       ),
       'Walk fixture: source and clinical review noted for the test.',
       now()
FROM public.logbook_templates t WHERE t.slug = 'intake-walk-template';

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

SELECT set_config('request.jwt.claim.sub', (SELECT first_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
INSERT INTO walk_out SELECT 'first', public.request_intake_application('intake-walk', 'first in');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', (SELECT second_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
INSERT INTO walk_out SELECT 'second', public.request_intake_application('intake-walk', NULL);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', (SELECT third_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
INSERT INTO walk_out SELECT 'third', public.request_intake_application('intake-walk', NULL);
RESET ROLE;

DO $$
BEGIN
  IF (SELECT count(*) FROM public.intake_applications
      WHERE specialty_id = (SELECT specialty_id FROM walk_ids) AND profile_id IS NULL) > 0 THEN
    RAISE EXCEPTION 'FAILED step 0: a queue row exists without an account behind it';
  END IF;
  RAISE NOTICE 'PASS step 0: every queue row carries the account that made it';
END $$;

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
SELECT set_config('request.jwt.claim.sub', (SELECT first_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.request_intake_application('intake-walk', NULL);
    RAISE EXCEPTION 'SECURITY_TEST_FAILED: a duplicate application was accepted';
  EXCEPTION WHEN SQLSTATE 'MR008' THEN
    RAISE NOTICE 'PASS step 2: one account cannot apply twice for the same specialty (MR008)';
  END;
END $$;
RESET ROLE;

-- The account-free door is closed: the old function is gone.
DO $$
BEGIN
  IF to_regprocedure('public.submit_intake_application(text,text,text,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'FAILED step 2b: the account-free application function still exists';
  END IF;
  RAISE NOTICE 'PASS step 2b: there is no way to apply without an account';
END $$;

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
  IF NOT EXISTS (
    SELECT 1
    FROM public.training_enrollments e
    JOIN public.logbook_instances i ON i.enrollment_id = e.id
    WHERE e.trainee_profile_id = (SELECT first_id FROM walk_ids)
      AND e.specialty_id = (SELECT specialty_id FROM walk_ids)
      AND e.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'FAILED step 3: accepting did not enrol the applicant';
  END IF;
  RAISE NOTICE 'PASS step 3a: acceptance took the free seat and created the enrollment and logbook';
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

-- And through their account, which is the view the portal shows them now.
SELECT set_config('request.jwt.claim.sub', (SELECT second_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
INSERT INTO walk_out SELECT 'mine', public.my_intake_applications();
RESET ROLE;

DO $$
DECLARE
  v_rows jsonb;
  v_row jsonb;
BEGIN
  SELECT payload INTO v_rows FROM walk_out WHERE label = 'mine';
  IF jsonb_array_length(v_rows) <> 1 THEN
    RAISE EXCEPTION 'FAILED step 7b: expected exactly one row of their own, found %', v_rows;
  END IF;
  v_row := v_rows -> 0;
  IF v_row ->> 'status' <> 'OFFERED' OR (v_row ->> 'position')::integer <> 1 THEN
    RAISE EXCEPTION 'FAILED step 7b: expected OFFERED at position 1, found %', v_row;
  END IF;
  IF v_row ? 'mentor' OR v_row::text ILIKE '%Mentor Fixture%' THEN
    RAISE EXCEPTION 'FAILED step 7b: their own view leaked a mentor name: %', v_row;
  END IF;
  RAISE NOTICE 'PASS step 7b: the trainee reads their own place through their account, with no mentor name';
END $$;

-- And the one-row read the notifier uses: their own row, and nothing for anyone else.
SELECT id AS second_app FROM public.intake_applications WHERE email = 'second@applicant.test' \gset

SELECT set_config('request.jwt.claim.sub', (SELECT second_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
INSERT INTO walk_out SELECT 'one', public.my_intake_application(:'second_app'::uuid);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', (SELECT third_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;
INSERT INTO walk_out SELECT 'other', coalesce(public.my_intake_application(:'second_app'::uuid), 'null'::jsonb);
RESET ROLE;

DO $$
DECLARE
  v_one jsonb;
  v_other jsonb;
BEGIN
  SELECT payload INTO v_one FROM walk_out WHERE label = 'one';
  SELECT payload INTO v_other FROM walk_out WHERE label = 'other';
  IF v_one ->> 'status' IS DISTINCT FROM 'OFFERED' THEN
    RAISE EXCEPTION 'FAILED step 7c: expected the caller''s own application, found %', v_one;
  END IF;
  IF v_other IS DISTINCT FROM 'null'::jsonb THEN
    RAISE EXCEPTION 'FAILED step 7c: another trainee could read it: %', v_other;
  END IF;
  RAISE NOTICE 'PASS step 7c: the notifier reads the caller''s own application and nothing else';
END $$;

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
-- 7d. The profile the reviewer opens carries the account and its documents.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_rows jsonb;
  v_row jsonb;
BEGIN
  v_rows := app_private.admin_list_applications() -> 'applications';
  IF jsonb_array_length(v_rows) = 0 THEN
    RAISE EXCEPTION 'FAILED step 7d: the queue came back empty';
  END IF;
  v_row := v_rows -> 0;
  IF NOT (v_row ? 'account_created_at' AND v_row ? 'email_confirmed' AND v_row ? 'documents'
          AND v_row ? 'university_name' AND v_row ? 'account_status' AND v_row ? 'year_of_study') THEN
    RAISE EXCEPTION 'FAILED step 7d: the profile fields are missing: %', v_row;
  END IF;
  IF jsonb_typeof(v_row -> 'documents') <> 'array' THEN
    RAISE EXCEPTION 'FAILED step 7d: documents is not an array: %', v_row -> 'documents';
  END IF;
  RAISE NOTICE 'PASS step 7d: every queue row carries the account and its documents';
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

-- ---------------------------------------------------------------------------
-- 9. Admission no longer needs an approved mentor: a specialty with no approved
--    capacity admits, unassigned. A full specialty still waits in the numbered list.
-- ---------------------------------------------------------------------------
RESET ROLE;

INSERT INTO public.specialties (slug, name_en, name_ar)
VALUES ('intake-walk-nocap', 'Walk No Capacity', 'تخصص بلا مقاعد');

INSERT INTO public.intake_applications (full_name, email, specialty_id, status, rank_position, profile_id)
SELECT 'No Capacity', 'nocap@applicant.test', s.id, 'UNDER_REVIEW', 1, (SELECT first_id FROM walk_ids)
FROM public.specialties s WHERE s.slug = 'intake-walk-nocap';

CREATE TEMP TABLE walk_nocap ON COMMIT DROP AS
SELECT id AS app_id FROM public.intake_applications WHERE email = 'nocap@applicant.test';
GRANT SELECT ON walk_nocap TO authenticated;

SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_id uuid := (SELECT app_id FROM walk_nocap);
BEGIN
  PERFORM public.admin_decide_application(v_id, 'ACCEPT');
  RAISE NOTICE 'PASS step 9a: accepting into a specialty with no approved mentor went through';
END $$;

RESET ROLE;

DO $$
DECLARE
  v_status text;
  v_mentor uuid;
BEGIN
  SELECT status, mentor_profile_id INTO v_status, v_mentor
  FROM public.intake_applications WHERE id = (SELECT app_id FROM walk_nocap);
  IF v_status IS DISTINCT FROM 'ACCEPTED' THEN
    RAISE EXCEPTION 'FAILED step 9a: accept left the application at % instead of ACCEPTED', coalesce(v_status, 'nothing');
  END IF;
  IF v_mentor IS NOT NULL THEN
    RAISE EXCEPTION 'FAILED step 9a: an unassigned admission picked up a mentor anyway';
  END IF;
  RAISE NOTICE 'PASS step 9a: the admission is recorded with no mentor, explicitly';
END $$;

-- 9b: a mentor who is not approved to train cannot hold seats, and their row stops counting.
UPDATE public.mentor_profiles SET profile_status = 'PENDING_REVIEW'
WHERE profile_id = (SELECT mentor_id FROM walk_ids);

DO $$
DECLARE v_configured boolean;
BEGIN
  SELECT app_private.intake_capacity_configured((SELECT specialty_id FROM walk_ids)) INTO v_configured;
  IF v_configured THEN
    RAISE EXCEPTION 'FAILED step 9b: a mentor pending review still counted as configured capacity';
  END IF;
  IF app_private.intake_has_free_seat((SELECT specialty_id FROM walk_ids)) THEN
    RAISE EXCEPTION 'FAILED step 9b: a mentor pending review still reported a free seat';
  END IF;
  IF app_private.intake_next_mentor((SELECT specialty_id FROM walk_ids)) IS NOT NULL THEN
    RAISE EXCEPTION 'FAILED step 9b: a mentor pending review was still offered an applicant';
  END IF;
  RAISE NOTICE 'PASS step 9b: seats held by a mentor pending review do not count';
END $$;

SELECT set_config('request.jwt.claim.sub', (SELECT owner_id::text FROM walk_ids), true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    PERFORM public.admin_set_mentor_capacity(
      (SELECT mentor_id FROM walk_ids), (SELECT specialty_id FROM walk_ids), 2
    );
    RAISE EXCEPTION 'FAILED step 9c: seats were set for a mentor who is not approved to train';
  EXCEPTION WHEN SQLSTATE 'MR011' THEN
    RAISE NOTICE 'PASS step 9c: seats for a mentor who is not approved to train are refused (MR011)';
  END;
END $$;

RESET ROLE;

UPDATE public.mentor_profiles SET profile_status = 'APPROVED'
WHERE profile_id = (SELECT mentor_id FROM walk_ids);

DO $$
BEGIN
  IF NOT app_private.intake_capacity_configured((SELECT specialty_id FROM walk_ids)) THEN
    RAISE EXCEPTION 'FAILED step 9d: an approved mentor with seats stopped counting';
  END IF;
  RAISE NOTICE 'PASS step 9d: an approved mentor with seats still counts as configured capacity';
END $$;

RESET ROLE;

ROLLBACK;
