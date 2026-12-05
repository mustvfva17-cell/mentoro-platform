-- Close the mentor-review guard on directly assigned enrollments.
--
-- mentor_review_html_logbook_item compared the actor to the enrollment's mentor with
-- `v_actor_id <> v_mentor_id`. A DIRECT enrollment has no mentor, so that comparison is
-- NULL, and for an actor who is a mentor the whole condition collapsed to NULL and the
-- IF never fired: any mentor could review any directly assigned trainee's logbook,
-- across trainees. A null mentor is now a refusal instead of a pass.
--
-- This patches the live definition instead of re-creating it from a copy. The copy this
-- was first written from predates the specialty registrations, and replaying it would
-- reset the function's HTML path allowlist to the two routes it had then, silently
-- locking mentor review for every specialty registered afterwards.

DO $patch_mentor_review_guard$
DECLARE
  v_function regprocedure := 'app_private.mentor_review_html_logbook_item(uuid,text,text,text,text)'::regprocedure;
  v_definition text;
  v_updated text;
  v_new text := 'IF v_mentor_id IS NULL OR v_actor_id <> v_mentor_id OR NOT app_private.is_mentor() THEN';
  v_old text := 'IF v_actor_id <> v_mentor_id OR NOT app_private.is_mentor() THEN';
BEGIN
  v_definition := pg_catalog.pg_get_functiondef(v_function);

  -- Already applied: leave it alone so a re-run is a no-op.
  IF pg_catalog.strpos(v_definition, v_new) > 0 THEN
    RETURN;
  END IF;

  IF pg_catalog.strpos(v_definition, v_old) = 0 THEN
    RAISE EXCEPTION 'Mentor review guard patch expected the actor-versus-mentor comparison in mentor_review_html_logbook_item';
  END IF;

  v_updated := pg_catalog.replace(v_definition, v_old, v_new);

  IF v_updated = v_definition OR pg_catalog.strpos(v_updated, v_new) = 0 THEN
    RAISE EXCEPTION 'Mentor review guard patch did not change mentor_review_html_logbook_item';
  END IF;

  EXECUTE v_updated;
END;
$patch_mentor_review_guard$;
