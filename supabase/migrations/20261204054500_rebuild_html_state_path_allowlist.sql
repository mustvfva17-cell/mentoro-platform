-- Rebuild the HTML path allowlist inside save_my_logbook_html_state from the registry.
--
-- The allowlist inside this function is maintained by textual surgery: every specialty
-- registration appends its route to the definition. That makes it fragile, and it broke
-- once already - a later migration re-created the function from a copy taken before the
-- registrations, and the list silently fell back to six routes, so trainees outside
-- those six could open a logbook and not save.
--
-- This repairs the definition from the source of truth instead of from a list: the set
-- of enabled routes in public.logbook_runtimes. It is a no-op when every registered
-- route is already present, so it is safe on a healthy database and it fixes a narrowed
-- one. It never removes a route the function already allows, because a route that is no
-- longer registered may still have state behind it that has to stay readable.

DO $rebuild_html_state_allowlist$
DECLARE
  v_function regprocedure := 'app_private.save_my_logbook_html_state(uuid,jsonb,bigint)'::regprocedure;
  v_definition text;
  v_anchor text := 'coalesce(v_template_definition ->> ''html_path'', '''') NOT IN (';
  v_start integer;
  v_end integer;
  v_missing text[];
  v_routes text[];
  v_list text;
  v_updated text;
BEGIN
  IF to_regprocedure('app_private.save_my_logbook_html_state(uuid,jsonb,bigint)') IS NULL THEN
    RAISE EXCEPTION 'Repair expected app_private.save_my_logbook_html_state(uuid,jsonb,bigint) to exist';
  END IF;

  v_definition := pg_catalog.pg_get_functiondef(v_function);

  SELECT array_agg(r.html_path ORDER BY r.html_path) INTO v_routes
  FROM public.logbook_runtimes r
  WHERE r.is_enabled = true;

  IF v_routes IS NULL THEN
    RETURN;
  END IF;

  -- Every registered route already allowed: nothing to repair.
  SELECT array_agg(route) INTO v_missing
  FROM unnest(v_routes) AS route
  WHERE pg_catalog.strpos(v_definition, quote_literal(route)) = 0;

  IF v_missing IS NULL THEN
    RETURN;
  END IF;

  v_start := pg_catalog.strpos(v_definition, v_anchor);
  IF v_start = 0 THEN
    RAISE EXCEPTION 'Repair expected the HTML path allowlist anchor in save_my_logbook_html_state';
  END IF;
  v_start := v_start + pg_catalog.length(v_anchor);
  v_end := pg_catalog.strpos(pg_catalog.substr(v_definition, v_start), ')');
  IF v_end = 0 THEN
    RAISE EXCEPTION 'Repair could not find the end of the HTML path allowlist';
  END IF;

  -- Keep whatever the definition already allows, then add every registered route.
  SELECT array_agg(DISTINCT path ORDER BY path) INTO v_routes
  FROM (
    SELECT quote_literal(m[1]) AS path
    FROM pg_catalog.regexp_matches(
      pg_catalog.substr(v_definition, v_start, v_end - 1),
      '''(/logbooks/[^'']+)''', 'g'
    ) AS m
    UNION
    SELECT quote_literal(r.html_path)
    FROM public.logbook_runtimes r
    WHERE r.is_enabled = true
  ) AS all_paths;

  v_list := array_to_string(v_routes, E',\n       ');

  -- Replace exactly the text between the anchor and its closing paren, keeping the paren.
  v_updated := pg_catalog.substr(v_definition, 1, v_start - 1)
    || v_list
    || pg_catalog.substr(v_definition, v_start + v_end - 1);

  IF v_updated = v_definition THEN
    RAISE EXCEPTION 'Repair did not change save_my_logbook_html_state';
  END IF;

  EXECUTE v_updated;
END;
$rebuild_html_state_allowlist$;
