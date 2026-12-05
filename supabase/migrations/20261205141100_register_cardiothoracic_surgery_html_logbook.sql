-- Add the trusted Cardiothoracic Surgery HTML route without changing any authorization, enrollment
-- ownership, revision checking, or mentor-review logic. The definition of each function is
-- read back and one fixed path is appended to its allowlist, directly after the
-- /logbooks/neurosurgery/index.html route that the previous registration added.
DO $register_cardiothoracic_surgery$
DECLARE
  v_function regprocedure;
  v_definition text;
  v_updated_definition text;
  v_old_path text := quote_literal('/logbooks/neurosurgery/index.html');
  v_new_path text := quote_literal('/logbooks/neurosurgery/index.html')
    || ', ' || quote_literal('/logbooks/cardiothoracic-surgery/index.html');
  v_functions regprocedure[] := ARRAY[
    'app_private.admin_assign_trainee_enrollment_logbook(uuid,uuid,text,uuid)'::regprocedure,
    'app_private.admin_publish_logbook_template_version(uuid,text)'::regprocedure,
    'app_private.get_my_logbook_html_item_reviews(uuid)'::regprocedure,
    'app_private.get_my_logbook_html_state(uuid)'::regprocedure,
    'app_private.guard_logbook_template_version_schema()'::regprocedure,
    'app_private.mentor_review_html_logbook_item(uuid,text,text,text,text)'::regprocedure,
    'app_private.save_my_logbook_html_state(uuid,jsonb,bigint)'::regprocedure
  ];
BEGIN
  FOREACH v_function IN ARRAY v_functions
  LOOP
    v_definition := pg_catalog.pg_get_functiondef(v_function);

    IF pg_catalog.strpos(v_definition, v_old_path) = 0 THEN
      RAISE EXCEPTION 'Cardiothoracic Surgery registration expected the /logbooks/neurosurgery/ route in %', v_function;
    END IF;

    IF pg_catalog.strpos(v_definition, quote_literal('/logbooks/cardiothoracic-surgery/index.html')) > 0 THEN
      RAISE EXCEPTION '% already allows the Cardiothoracic Surgery route', v_function;
    END IF;

    v_updated_definition := pg_catalog.replace(v_definition, v_old_path, v_new_path);

    IF v_updated_definition = v_definition
       OR pg_catalog.strpos(v_updated_definition, quote_literal('/logbooks/cardiothoracic-surgery/index.html')) = 0 THEN
      RAISE EXCEPTION 'Could not extend the HTML route allowlist in %', v_function;
    END IF;

    EXECUTE v_updated_definition;
  END LOOP;
END;
$register_cardiothoracic_surgery$;

-- The runtime the browser may open, and the roadmap total the training-record certificate
-- divides logged items by. Both are required before a trainee can be enrolled.
INSERT INTO public.logbook_runtimes (html_path, specialty_id, is_enabled)
SELECT '/logbooks/cardiothoracic-surgery/index.html', s.id, true
FROM public.specialties s
WHERE s.slug = 'cardiothoracic-surgery'
ON CONFLICT (html_path) DO NOTHING;

-- Registration must never be silent: if the specialty row is missing this migration stops
-- instead of leaving the route unregistered.
DO $assert_cardiothoracic_surgery_runtime$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.logbook_runtimes
    WHERE html_path = '/logbooks/cardiothoracic-surgery/index.html'
  ) THEN
    RAISE EXCEPTION 'The Cardiothoracic Surgery runtime row is missing: the specialty row must exist before registration';
  END IF;
END;
$assert_cardiothoracic_surgery_runtime$;
