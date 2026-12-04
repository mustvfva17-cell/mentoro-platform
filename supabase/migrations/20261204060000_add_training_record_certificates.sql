-- A verified training record the trainee can hand to a program director.
--
-- The record is a one-page certificate built from data that is already stored: the
-- trainee profile, the enrollment, the specialty and the logbook HTML state. It carries
-- counts only. No case title, diagnosis, patient detail or note text is ever copied into
-- it, because the page leaves the platform and the trainee's notes do not.
--
-- The certificate is only worth something if the numbers on it are the numbers Mentoro
-- holds. So:
--   1. Every number is recomputed here, from stored rows. The caller supplies an
--      instance id and nothing else; there is no parameter a browser could use to type
--      a count.
--   2. The result is frozen as a snapshot row with a short public code. The page a
--      verifier opens reads that row, so a corrected logbook never rewrites history.
--   3. The snapshot is hashed and the hash is signed with a key that lives in
--      app_private, so a row edited directly in the database fails its own check.
--
-- What this does not do: stop someone from faking the paper. A screenshot can be
-- retouched. The page is the check, and the page says so.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1. The curriculum size the coverage meter divides by
-- ---------------------------------------------------------------------------
-- The roadmap denominator lives in the shipped content.json of each logbook, not in the
-- database, so the portal reads it in the browser. A certificate cannot take that number
-- from the browser. It is copied here once, per template version, and the seed is kept
-- honest by scripts/check-curriculum-roadmap-totals.mjs, which compares these values
-- with public/logbooks/<slug>/content.json on every contract run.
-- NULL means the logbook has no roadmap catalogue; the certificate then prints the
-- number of logged items without a percentage.

ALTER TABLE public.logbook_template_versions
  ADD COLUMN IF NOT EXISTS roadmap_total integer;

ALTER TABLE public.logbook_template_versions
  DROP CONSTRAINT IF EXISTS logbook_template_versions_roadmap_total_check;
ALTER TABLE public.logbook_template_versions
  ADD CONSTRAINT logbook_template_versions_roadmap_total_check
  CHECK (roadmap_total IS NULL OR roadmap_total > 0);

UPDATE public.logbook_template_versions AS v
SET roadmap_total = c.total
FROM (VALUES
  ('/logbooks/cardiology/index.html', 117),
  ('/logbooks/dermatology/index.html', 117),
  ('/logbooks/emergency-medicine/index.html', 144),
  ('/logbooks/endocrinology-and-diabetes/index.html', 83),
  ('/logbooks/ent/index.html', 175),
  ('/logbooks/gastroenterology/index.html', 145),
  ('/logbooks/hematology/index.html', 78),
  ('/logbooks/infectious-diseases/index.html', 91),
  ('/logbooks/nephrology/index.html', 99),
  ('/logbooks/neurology/index.html', 115),
  ('/logbooks/obgyn/index.html', 177),
  ('/logbooks/ophthalmology-clinical/index.html', 131),
  ('/logbooks/ophthalmology/index.html', 49),
  ('/logbooks/orthopedics/index.html', 143),
  ('/logbooks/pediatric-surgery/index.html', 140),
  ('/logbooks/psychiatry/index.html', 123),
  ('/logbooks/pulmonology/index.html', 87),
  ('/logbooks/radiology/index.html', 112),
  ('/logbooks/rheumatology/index.html', 71),
  ('/logbooks/urology/index.html', 146)
) AS c(path, total)
WHERE v.template_definition ->> 'html_path' = c.path
  AND v.roadmap_total IS DISTINCT FROM c.total;

-- ---------------------------------------------------------------------------
-- 2. Issued records
-- ---------------------------------------------------------------------------
-- One row per issued certificate. The snapshot is the whole public payload, so the page
-- never joins back to live tables and never shows a number that was not issued.

CREATE TABLE IF NOT EXISTS public.training_record_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_code text NOT NULL UNIQUE,
  trainee_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  instance_id uuid NOT NULL REFERENCES public.logbook_instances(id) ON DELETE RESTRICT,
  enrollment_id uuid NOT NULL REFERENCES public.training_enrollments(id) ON DELETE RESTRICT,
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE RESTRICT,
  template_version_id uuid NOT NULL REFERENCES public.logbook_template_versions(id) ON DELETE RESTRICT,
  snapshot jsonb NOT NULL,
  content_hash text NOT NULL,
  signature text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  superseded_by uuid REFERENCES public.training_record_certificates(id) ON DELETE SET NULL,
  voided_at timestamptz,
  void_reason text,
  CONSTRAINT training_record_certificates_code_shape
    CHECK (public_code ~ '^MNT-[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  CONSTRAINT training_record_certificates_snapshot_object
    CHECK (jsonb_typeof(snapshot) = 'object'),
  CONSTRAINT training_record_certificates_hash_shape
    CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT training_record_certificates_signature_shape
    CHECK (signature ~ '^[0-9a-f]{64}$'),
  CONSTRAINT training_record_certificates_void_pair
    CHECK ((voided_at IS NULL AND void_reason IS NULL) OR voided_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS training_record_certificates_trainee_idx
  ON public.training_record_certificates (trainee_profile_id, issued_at DESC);

ALTER TABLE public.training_record_certificates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.training_record_certificates
  FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. The signing key
-- ---------------------------------------------------------------------------
-- Never leaves the database. Only the SECURITY DEFINER functions below read it, and no
-- role is granted anything on the table, so a leaked publishable key cannot forge a row
-- that passes its own check.

CREATE TABLE IF NOT EXISTS app_private.training_record_signing_keys (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  secret bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE app_private.training_record_signing_keys
  FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO app_private.training_record_signing_keys (id, secret)
SELECT true, pg_catalog.uuid_send(gen_random_uuid()) || pg_catalog.uuid_send(gen_random_uuid())
WHERE NOT EXISTS (SELECT 1 FROM app_private.training_record_signing_keys);

-- pgcrypto is the only way to get a real HMAC in PostgreSQL. Supabase installs it in the
-- extensions schema, but older projects may carry it in public, so the schema is looked
-- up at call time instead of assumed.
CREATE OR REPLACE FUNCTION app_private.hmac_sha256_hex(p_data text, p_key bytea)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_schema text;
  v_result text;
BEGIN
  SELECT n.nspname INTO v_schema
  FROM pg_catalog.pg_extension e
  JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pgcrypto';

  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'pgcrypto is required to sign a training record' USING ERRCODE = '0A000';
  END IF;

  EXECUTE pg_catalog.format(
    'SELECT pg_catalog.encode(%I.hmac(pg_catalog.convert_to($1, ''UTF8''), $2, ''sha256''), ''hex'')',
    v_schema
  ) INTO v_result USING p_data, p_key;

  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION app_private.hmac_sha256_hex(text, bytea)
  FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Issuing a record
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.issue_training_record(p_instance_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_instance public.logbook_instances%ROWTYPE;
  v_enrollment public.training_enrollments%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_trainee public.trainee_profiles%ROWTYPE;
  v_specialty public.specialties%ROWTYPE;
  v_template public.logbook_template_versions%ROWTYPE;
  v_state jsonb;
  v_sessions integer := 0;
  v_cases integer := 0;
  v_procedures integer := 0;
  v_emergency integer := 0;
  v_done integer := 0;
  v_first date;
  v_last date;
  v_weeks integer;
  v_total integer;
  v_completed boolean := false;
  v_snapshot jsonb;
  v_hash text;
  v_signature text;
  v_secret bytea;
  v_code text;
  v_issued_at timestamptz := now();
  v_existing public.training_record_certificates%ROWTYPE;
  v_attempt integer := 0;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_entropy bytea;
  v_random text;
  v_index integer;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in before issuing a training record' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_instance FROM public.logbook_instances i WHERE i.id = p_instance_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Logbook instance not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_enrollment FROM public.training_enrollments e WHERE e.id = v_instance.enrollment_id;
  IF NOT FOUND OR v_enrollment.trainee_profile_id <> v_actor THEN
    RAISE EXCEPTION 'This logbook does not belong to you' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles p WHERE p.id = v_actor;
  SELECT * INTO v_trainee FROM public.trainee_profiles t WHERE t.profile_id = v_actor;
  SELECT * INTO v_specialty FROM public.specialties s WHERE s.id = v_enrollment.specialty_id;
  SELECT * INTO v_template FROM public.logbook_template_versions tv WHERE tv.id = v_instance.template_version_id;

  IF v_profile.full_name IS NULL OR btrim(v_profile.full_name) = '' THEN
    RAISE EXCEPTION 'A record needs the trainee name on the profile' USING ERRCODE = '22023';
  END IF;

  SELECT s.state INTO v_state FROM public.logbook_html_states s WHERE s.instance_id = p_instance_id;
  v_state := coalesce(v_state, '{}'::jsonb);

  IF jsonb_typeof(v_state -> 'sessions') = 'array' THEN
    v_sessions := jsonb_array_length(v_state -> 'sessions');
  END IF;
  IF jsonb_typeof(v_state -> 'cases') = 'array' THEN
    v_cases := jsonb_array_length(v_state -> 'cases');
  END IF;
  IF jsonb_typeof(v_state -> 'procedures') = 'array' THEN
    v_procedures := jsonb_array_length(v_state -> 'procedures');
  END IF;
  IF jsonb_typeof(v_state -> 'emergency') = 'array' THEN
    v_emergency := jsonb_array_length(v_state -> 'emergency');
  END IF;
  IF jsonb_typeof(v_state -> 'roadmap') = 'object' THEN
    SELECT count(*) INTO v_done
    FROM jsonb_each(v_state -> 'roadmap') AS kv
    WHERE kv.value = '"done"'::jsonb;
  END IF;

  IF v_sessions + v_cases + v_procedures + v_emergency = 0 THEN
    RAISE EXCEPTION 'A record needs at least one logged entry' USING ERRCODE = '22023';
  END IF;

  -- The record's date range comes from the entries themselves, not from the enrollment,
  -- because it says "بداية السجل" and "آخر قيد": what the trainee actually logged.
  SELECT min(entry_date), max(entry_date) INTO v_first, v_last
  FROM (
    SELECT (item ->> 'date')::date AS entry_date
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_state -> 'sessions') = 'array' THEN v_state -> 'sessions' ELSE '[]'::jsonb END
    ) AS item
    WHERE (item ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'
    UNION ALL
    SELECT (item ->> 'date')::date
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_state -> 'cases') = 'array' THEN v_state -> 'cases' ELSE '[]'::jsonb END
    ) AS item
    WHERE (item ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'
    UNION ALL
    SELECT (item ->> 'date')::date
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_state -> 'procedures') = 'array' THEN v_state -> 'procedures' ELSE '[]'::jsonb END
    ) AS item
    WHERE (item ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'
    UNION ALL
    SELECT (item ->> 'date')::date
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_state -> 'emergency') = 'array' THEN v_state -> 'emergency' ELSE '[]'::jsonb END
    ) AS item
    WHERE (item ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'
  ) AS entries;

  IF v_first IS NULL OR v_last IS NULL THEN
    v_first := v_enrollment.starts_at::date;
    v_last := greatest(v_enrollment.starts_at::date, least(current_date, v_enrollment.ends_at::date));
  END IF;
  v_weeks := greatest(1, ceil(((v_last - v_first) + 1) / 7.0)::integer);

  v_total := v_template.roadmap_total;
  v_completed := (v_total IS NOT NULL AND v_total > 0 AND v_done >= v_total)
    OR v_enrollment.status = 'COMPLETED';

  v_snapshot := jsonb_build_object(
    'version', 1,
    'name', btrim(v_profile.full_name),
    'university', nullif(btrim(coalesce(v_trainee.university_name, '')), ''),
    'faculty', nullif(btrim(coalesce(v_trainee.faculty_name, '')), ''),
    'year_of_study', v_trainee.year_of_study,
    'specialty_ar', coalesce(v_specialty.name_ar, v_specialty.name_en),
    'specialty_en', v_specialty.name_en,
    'coverage_done', v_done,
    'coverage_total', v_total,
    'sessions', v_sessions,
    'cases', v_cases,
    'procedures', v_procedures,
    'emergency', v_emergency,
    'first_entry', v_first,
    'last_entry', v_last,
    'weeks', v_weeks,
    'completed', v_completed
  );

  -- Issuing the same record twice returns the code that already exists. A trainee who
  -- taps the button again should get the same piece of paper, not a second code that
  -- says the same thing. The comparison ignores the issue timestamp, which is the one
  -- field that must differ between two otherwise identical records.
  SELECT * INTO v_existing
  FROM public.training_record_certificates c
  WHERE c.instance_id = p_instance_id
    AND (c.snapshot - 'issued_at') = v_snapshot
    AND c.voided_at IS NULL
    AND c.superseded_by IS NULL
  ORDER BY c.issued_at DESC
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'code', v_existing.public_code,
      'issued_at', v_existing.issued_at,
      'snapshot', v_existing.snapshot,
      'hash_prefix', left(v_existing.content_hash, 8),
      'reused', true
    );
  END IF;

  v_snapshot := v_snapshot || jsonb_build_object('issued_at', v_issued_at);
  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_snapshot::text, 'UTF8')), 'hex');

  SELECT k.secret INTO v_secret FROM app_private.training_record_signing_keys k WHERE k.id = true;
  IF v_secret IS NULL THEN
    RAISE EXCEPTION 'The training record signing key is missing' USING ERRCODE = 'P0002';
  END IF;
  v_signature := app_private.hmac_sha256_hex(v_hash, v_secret);

  -- 16 random bytes from a v4 UUID: no extension dependency, and enough for a code.
  v_entropy := pg_catalog.uuid_send(gen_random_uuid());

  LOOP
    v_attempt := v_attempt + 1;
    v_random := '';
    FOR v_index IN 0..7 LOOP
      v_random := v_random || pg_catalog.substr(v_alphabet, (pg_catalog.get_byte(v_entropy, v_index) % 32) + 1, 1);
    END LOOP;
    v_code := 'MNT-' || pg_catalog.substr(v_random, 1, 4) || '-' || pg_catalog.substr(v_random, 5, 4);

    BEGIN
      INSERT INTO public.training_record_certificates (
        public_code, trainee_profile_id, instance_id, enrollment_id, specialty_id,
        template_version_id, snapshot, content_hash, signature, issued_at
      ) VALUES (
        v_code, v_actor, v_instance.id, v_enrollment.id, v_enrollment.specialty_id,
        v_instance.template_version_id, v_snapshot, v_hash, v_signature, v_issued_at
      );
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 5 THEN
        RAISE EXCEPTION 'Could not allocate a unique record code' USING ERRCODE = 'P0001';
      END IF;
      v_entropy := pg_catalog.uuid_send(gen_random_uuid());
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'code', v_code,
    'issued_at', v_issued_at,
    'snapshot', v_snapshot,
    'hash_prefix', left(v_hash, 8),
    'reused', false
  );
END;
$$;
REVOKE ALL ON FUNCTION app_private.issue_training_record(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.issue_training_record(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.issue_my_training_record(p_instance_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.issue_training_record(p_instance_id);
$$;
REVOKE ALL ON FUNCTION public.issue_my_training_record(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_my_training_record(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Reading a record back, for anyone holding the code
-- ---------------------------------------------------------------------------
-- This is the one public read in the platform: a program director has no account and
-- must not need one. It returns exactly what the certificate prints and nothing else,
-- and it returns the numbers only while the row still matches its own hash and
-- signature.

CREATE OR REPLACE FUNCTION app_private.get_training_record(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_row public.training_record_certificates%ROWTYPE;
  v_secret bytea;
BEGIN
  IF v_code !~ '^MNT-[A-Z0-9]{4}-[A-Z0-9]{4}$' THEN
    RETURN jsonb_build_object('status', 'NOT_FOUND');
  END IF;

  SELECT * INTO v_row FROM public.training_record_certificates c WHERE c.public_code = v_code;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'NOT_FOUND');
  END IF;

  SELECT k.secret INTO v_secret FROM app_private.training_record_signing_keys k WHERE k.id = true;

  IF v_secret IS NULL
     OR v_row.signature IS DISTINCT FROM app_private.hmac_sha256_hex(v_row.content_hash, v_secret)
     OR v_row.content_hash IS DISTINCT FROM
        pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_row.snapshot::text, 'UTF8')), 'hex') THEN
    -- The row no longer matches what was signed. Do not print numbers that cannot be
    -- trusted; the reader is told the record is not usable.
    RETURN jsonb_build_object('status', 'INVALID');
  END IF;

  IF v_row.voided_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'VOID',
      'issued_at', v_row.issued_at,
      'voided_at', v_row.voided_at,
      'void_reason', v_row.void_reason
    );
  END IF;

  IF v_row.superseded_by IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'SUPERSEDED', 'issued_at', v_row.issued_at);
  END IF;

  RETURN jsonb_build_object(
    'status', 'VALID',
    'issued_at', v_row.issued_at,
    'snapshot', v_row.snapshot,
    'hash_prefix', left(v_row.content_hash, 8)
  );
END;
$$;
REVOKE ALL ON FUNCTION app_private.get_training_record(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION app_private.get_training_record(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_training_record(p_code text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.get_training_record(p_code);
$$;
REVOKE ALL ON FUNCTION public.get_training_record(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_training_record(text) TO anon, authenticated;
