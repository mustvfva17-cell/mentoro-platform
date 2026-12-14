-- One client must not be able to spend the shared quota of a public endpoint.
-- The license endpoints already keep a hashed per-identifier window; this is the same
-- shape, generalised, for the unauthenticated public surface (the application form).
--
-- The limits live in the caller, not here: this function counts and answers, so the same
-- table serves a generous form limit today and a stricter one later without a schema change.
-- Nothing personal is stored - only a SHA-256 of the client identifier.

CREATE TABLE IF NOT EXISTS public.public_endpoint_rate_limits (
  identifier_hash text PRIMARY KEY CHECK (identifier_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.public_endpoint_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.public_endpoint_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.public_endpoint_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_public_endpoint_attempt(
  p_identifier_hash text,
  p_max_attempts integer DEFAULT 30,
  p_window_seconds integer DEFAULT 3600
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_started_at timestamptz;
  v_attempts integer;
BEGIN
  IF p_identifier_hash !~ '^[0-9a-f]{64}$'
     OR p_max_attempts NOT BETWEEN 1 AND 500
     OR p_window_seconds NOT BETWEEN 60 AND 86400 THEN
    RAISE EXCEPTION 'Invalid rate-limit parameters' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.public_endpoint_rate_limits AS rl (
    identifier_hash, window_started_at, attempt_count, updated_at
  ) VALUES (p_identifier_hash, pg_catalog.now(), 1, pg_catalog.now())
  ON CONFLICT (identifier_hash) DO UPDATE SET
    attempt_count = CASE
      WHEN rl.window_started_at <= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds) THEN 1
      ELSE rl.attempt_count + 1 END,
    window_started_at = CASE
      WHEN rl.window_started_at <= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds) THEN pg_catalog.now()
      ELSE rl.window_started_at END,
    updated_at = pg_catalog.now()
  RETURNING window_started_at, attempt_count INTO v_started_at, v_attempts;

  RETURN pg_catalog.jsonb_build_object(
    'allowed', v_attempts <= p_max_attempts,
    'attempts_remaining', greatest(0, p_max_attempts - v_attempts),
    'retry_after_seconds', greatest(1,
      ceil(extract(epoch FROM (v_started_at + pg_catalog.make_interval(secs => p_window_seconds) - pg_catalog.now())))::integer)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_public_endpoint_attempt(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_public_endpoint_attempt(text, integer, integer) TO service_role;

-- Windows are only useful while they are current; a month of stale hashes is just weight.
DELETE FROM public.public_endpoint_rate_limits WHERE window_started_at < now() - interval '30 days';
