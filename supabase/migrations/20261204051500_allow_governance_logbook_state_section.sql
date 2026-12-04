-- Let a logbook state carry a governance section.
--
-- The HTML runtimes gained a governance block (intimate-exam declarations and the
-- like), and save_my_logbook_html_state rejected any section it did not know, so a
-- runtime that wrote one could not save at all.
--
-- This patches the live definition rather than re-creating it from a copy. Re-creating
-- it from a copy is how the HTML path allowlist inside this function got silently
-- narrowed once already: the copy predates the specialty registrations, so replaying it
-- drops every route added after the copy was taken. A patch changes the two lines it
-- means to change and leaves the allowlist exactly as the registrations left it.

DO $patch_governance_section$
DECLARE
  v_function regprocedure := 'app_private.save_my_logbook_html_state(uuid,jsonb,bigint)'::regprocedure;
  v_definition text;
  v_updated text;
  v_already text := '''governance''';
  v_old_key text := 'IF v_key NOT IN (''sessions'', ''cases'', ''procedures'', ''roadmap'', ''emergency'', ''reflection'') THEN';
  v_new_key text := 'IF v_key NOT IN (''sessions'', ''cases'', ''procedures'', ''roadmap'', ''emergency'', ''reflection'', ''governance'') THEN';
  v_old_shape text := 'jsonb_typeof(p_state -> ''reflection'') IS DISTINCT FROM ''object'' THEN';
  v_new_shape text := 'jsonb_typeof(p_state -> ''reflection'') IS DISTINCT FROM ''object'''
    || E'\n     OR (p_state ? ''governance'' AND jsonb_typeof(p_state -> ''governance'') IS DISTINCT FROM ''object'') THEN';
BEGIN
  v_definition := pg_catalog.pg_get_functiondef(v_function);

  -- Already applied: leave it alone so a re-run is a no-op.
  IF pg_catalog.strpos(v_definition, v_already) > 0 THEN
    RETURN;
  END IF;

  IF pg_catalog.strpos(v_definition, v_old_key) = 0 THEN
    RAISE EXCEPTION 'Governance section patch expected the known section list in save_my_logbook_html_state';
  END IF;
  IF pg_catalog.strpos(v_definition, v_old_shape) = 0 THEN
    RAISE EXCEPTION 'Governance section patch expected the reflection shape check in save_my_logbook_html_state';
  END IF;

  v_updated := pg_catalog.replace(v_definition, v_old_key, v_new_key);
  v_updated := pg_catalog.replace(v_updated, v_old_shape, v_new_shape);

  IF v_updated = v_definition
     OR pg_catalog.strpos(v_updated, v_already) = 0
     OR pg_catalog.strpos(v_updated, v_new_shape) = 0 THEN
    RAISE EXCEPTION 'Governance section patch did not change save_my_logbook_html_state';
  END IF;

  EXECUTE v_updated;
END;
$patch_governance_section$;
