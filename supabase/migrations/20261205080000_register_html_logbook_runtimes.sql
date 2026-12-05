-- Register the HTML runtime path for every specialty template that declares one.
--
-- public.logbook_runtimes was seeded once, by 20261203120000_add_direct_specialty_access,
-- from the templates that existed at that moment. Every specialty seed added afterwards
-- created its specialty, template and version rows but never registered its path, so
-- app_private.admin_open_specialty_to_trainees refused those specialties with
-- "The logbook runtime <path> is not registered" (55000) and an administrator could not
-- open them to trainees at all. The table's own comment already says to seed it when a
-- specialty logbook is added; this makes that automatic and repeatable.
--
-- Data only. Idempotent: it adds the paths that are missing and changes nothing else.
-- A path already registered keeps its specialty_id and its is_enabled flag, so a runtime
-- that was deliberately disabled stays disabled.
INSERT INTO public.logbook_runtimes (html_path, specialty_id, is_enabled)
SELECT DISTINCT ON (v.template_definition ->> 'html_path')
       v.template_definition ->> 'html_path',
       t.specialty_id,
       true
FROM public.logbook_template_versions v
JOIN public.logbook_templates t ON t.id = v.template_id
WHERE v.template_definition ->> 'renderer' = 'HTML'
  AND coalesce(v.template_definition ->> 'html_path', '') <> ''
ORDER BY v.template_definition ->> 'html_path', v.created_at DESC
ON CONFLICT (html_path) DO NOTHING;
