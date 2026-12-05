-- Rollback-only integration check for direct specialty access.
-- Run against a disposable database that already has every migration applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/direct_specialty_access.sql
-- Nothing is committed: the whole script runs in a transaction that ends in ROLLBACK.

BEGIN;

DO $test$
DECLARE
  v_admin uuid := gen_random_uuid();
  v_trainee uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_specialty uuid;
  v_access uuid;
  v_result jsonb;
  v_enrollment uuid;
  v_instance uuid;
  v_summary jsonb;
  v_revision bigint;
  v_state jsonb;
  v_request uuid := gen_random_uuid();
BEGIN
  ---------------------------------------------------------------------------
  -- Fixtures: one administrator, one trainee, one unrelated account.
  ---------------------------------------------------------------------------
  INSERT INTO auth.users (id, email) VALUES
    (v_admin, 'admin-test@example.invalid'),
    (v_trainee, 'trainee-test@example.invalid'),
    (v_other, 'other-test@example.invalid');

  INSERT INTO public.profiles (id, email, full_name, account_status, verified_at) VALUES
    (v_admin, 'admin-test@example.invalid', 'Test Admin', 'VERIFIED', now()),
    (v_trainee, 'trainee-test@example.invalid', 'Test Trainee', 'VERIFIED', now()),
    (v_other, 'other-test@example.invalid', 'Unrelated', 'VERIFIED', now());

  INSERT INTO public.profile_roles (user_id, role) VALUES
    (v_admin, 'ADMIN'),
    (v_trainee, 'TRAINEE');

  INSERT INTO public.trainee_profiles (profile_id, university_name, faculty_name, year_of_study)
  VALUES (v_trainee, 'Mansoura', 'Medicine', 5)
  ON CONFLICT (profile_id) DO NOTHING;

  SELECT id INTO v_specialty FROM public.specialties WHERE slug = 'general-surgery';
  IF v_specialty IS NULL THEN
    RAISE EXCEPTION 'Test fixture missing: general-surgery specialty';
  END IF;

  ---------------------------------------------------------------------------
  -- 1. A trainee requests access.
  ---------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_trainee::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  v_access := public.request_specialty_access(v_specialty, 'أريد البدء بالجراحة العامة');
  IF v_access IS NULL THEN
    RAISE EXCEPTION 'FAIL 1: request_specialty_access returned no id';
  END IF;

  -- A second identical request returns the same row instead of duplicating it.
  IF public.request_specialty_access(v_specialty, NULL) <> v_access THEN
    RAISE EXCEPTION 'FAIL 1b: repeat request created a second row';
  END IF;

  RESET ROLE;
  IF NOT EXISTS (
    SELECT 1 FROM public.trainee_specialty_access a
    WHERE a.id = v_access AND a.status = 'REQUESTED' AND a.trainee_profile_id = v_trainee
  ) THEN
    RAISE EXCEPTION 'FAIL 1c: request row is not REQUESTED for the trainee';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.audit_logs al
    WHERE al.action = 'SPECIALTY_ACCESS_REQUESTED' AND al.entity_id = v_access
  ) THEN
    RAISE EXCEPTION 'FAIL 1d: request was not audited';
  END IF;

  ---------------------------------------------------------------------------
  -- 2. A trainee cannot decide their own request.
  ---------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_trainee::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.admin_decide_specialty_access(v_access, 'APPROVE', NULL, gen_random_uuid());
    RAISE EXCEPTION 'FAIL 2: a trainee approved their own request';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;

  ---------------------------------------------------------------------------
  -- 3. An administrator cannot approve a specialty whose logbook is not published.
  ---------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.admin_decide_specialty_access(v_access, 'APPROVE', NULL, gen_random_uuid());
    RAISE EXCEPTION 'FAIL 3: approval succeeded without a published logbook';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF;
    IF SQLERRM NOT LIKE '%no published logbook%' THEN RAISE; END IF;
  END;

  ---------------------------------------------------------------------------
  -- 4. The administrator opens the specialty, then approves.
  ---------------------------------------------------------------------------
  v_result := public.admin_open_specialty_to_trainees(v_specialty, 'فتح تجريبي للاختبار');
  IF (v_result ->> 'is_assignable')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL 4: specialty was not opened for trainees';
  END IF;

  v_result := public.admin_decide_specialty_access(v_access, 'APPROVE', 'موافق', v_request);
  v_enrollment := (v_result ->> 'enrollment_id')::uuid;
  v_instance := (v_result ->> 'logbook_instance_id')::uuid;

  IF v_enrollment IS NULL OR v_instance IS NULL THEN
    RAISE EXCEPTION 'FAIL 4b: approval did not return an enrollment and instance';
  END IF;
  RESET ROLE;

  IF NOT EXISTS (
    SELECT 1 FROM public.training_enrollments e
    WHERE e.id = v_enrollment
      AND e.kind = 'DIRECT'
      AND e.mentor_profile_id IS NULL
      AND e.offering_id IS NULL
      AND e.slot_id IS NULL
      AND e.source_application_id IS NULL
      AND e.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'FAIL 4c: the enrollment is not a DIRECT active enrollment';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.logbook_instances i
    WHERE i.id = v_instance AND i.enrollment_id = v_enrollment AND i.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'FAIL 4d: the logbook instance is not attached to the enrollment';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.trainee_specialty_access a
    WHERE a.id = v_access AND a.status = 'APPROVED' AND a.enrollment_id = v_enrollment
  ) THEN
    RAISE EXCEPTION 'FAIL 4e: the access row was not marked APPROVED';
  END IF;

  -- Replaying the same request id returns the original enrollment, not a second one.
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SET LOCAL ROLE authenticated;
  v_result := public.admin_decide_specialty_access(v_access, 'APPROVE', NULL, v_request);
  RESET ROLE;
  IF (v_result ->> 'replayed')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL 4f: a replayed request was not recognised as a replay';
  END IF;
  IF (v_result ->> 'enrollment_id')::uuid <> v_enrollment THEN
    RAISE EXCEPTION 'FAIL 4f2: replay returned a different enrollment';
  END IF;
  IF (SELECT count(*) FROM public.training_enrollments WHERE trainee_profile_id = v_trainee) <> 1 THEN
    RAISE EXCEPTION 'FAIL 4g: a second enrollment was created';
  END IF;

  ---------------------------------------------------------------------------
  -- 5. The existing save RPC accepts a DIRECT enrollment unchanged.
  ---------------------------------------------------------------------------
  v_state := jsonb_build_object(
    'sessions', jsonb_build_array(jsonb_build_object('id', gen_random_uuid()::text, 'date', '2026-12-03')),
    'cases', '[]'::jsonb,
    'procedures', '[]'::jsonb,
    'emergency', '[]'::jsonb,
    'roadmap', jsonb_build_object('gs-001', 'done', 'gs-002', 'done', 'gs-003', 'todo'),
    'reflection', '{}'::jsonb
  );

  PERFORM set_config('request.jwt.claim.sub', v_trainee::text, true);
  SET LOCAL ROLE authenticated;
  v_revision := public.save_my_logbook_html_state(v_instance, v_state, 0);
  IF v_revision <> 1 THEN
    RAISE EXCEPTION 'FAIL 5: first save did not produce revision 1 (got %)', v_revision;
  END IF;

  v_summary := public.get_my_logbook_summary(v_instance);
  IF (v_summary ->> 'roadmap_done')::int <> 2 THEN
    RAISE EXCEPTION 'FAIL 5b: summary roadmap_done is % (expected 2)', v_summary ->> 'roadmap_done';
  END IF;
  IF (v_summary ->> 'sessions')::int <> 1 THEN
    RAISE EXCEPTION 'FAIL 5c: summary sessions is % (expected 1)', v_summary ->> 'sessions';
  END IF;
  RESET ROLE;

  -- Another account cannot read the summary.
  PERFORM set_config('request.jwt.claim.sub', v_other::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.get_my_logbook_summary(v_instance);
    RAISE EXCEPTION 'FAIL 5d: an unrelated account read the summary';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;

  ---------------------------------------------------------------------------
  -- 6. Revoking ends access and archives the instance, keeping the data.
  ---------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SET LOCAL ROLE authenticated;
  v_result := public.admin_revoke_specialty_access(v_access, 'انتهى التدريب');
  RESET ROLE;

  IF NOT EXISTS (
    SELECT 1 FROM public.training_enrollments e
    WHERE e.id = v_enrollment AND e.status = 'CANCELLED' AND e.cancelled_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'FAIL 6: the enrollment was not cancelled';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.logbook_instances i
    WHERE i.id = v_instance AND i.status = 'ARCHIVED' AND i.archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'FAIL 6b: the instance was not archived';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.logbook_html_states s WHERE s.instance_id = v_instance AND s.revision = 1
  ) THEN
    RAISE EXCEPTION 'FAIL 6c: revocation deleted the saved logbook state';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_trainee::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.save_my_logbook_html_state(v_instance, v_state, 1);
    RAISE EXCEPTION 'FAIL 6d: a revoked logbook still accepted a save';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF;
    IF SQLERRM NOT LIKE '%read-only%' THEN RAISE; END IF;
  END;
  RESET ROLE;

  ---------------------------------------------------------------------------
  -- 7. Rejection path, and a new request after revocation is allowed.
  ---------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_trainee::text, true);
  SET LOCAL ROLE authenticated;
  v_access := public.request_specialty_access(v_specialty, 'طلب جديد بعد الإلغاء');
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SET LOCAL ROLE authenticated;
  v_result := public.admin_decide_specialty_access(v_access, 'REJECT', 'غير مكتمل', gen_random_uuid());
  RESET ROLE;

  IF (v_result ->> 'status') <> 'REJECTED' THEN
    RAISE EXCEPTION 'FAIL 7: rejection did not mark the request REJECTED';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.audit_logs al
    WHERE al.action = 'SPECIALTY_ACCESS_REJECTED' AND al.entity_id = v_access
  ) THEN
    RAISE EXCEPTION 'FAIL 7b: rejection was not audited';
  END IF;

  RAISE NOTICE 'direct_specialty_access: all checks passed';
END;
$test$;

ROLLBACK;
