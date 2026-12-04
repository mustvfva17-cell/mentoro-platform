-- Pre-flight for 20261203120000_add_direct_specialty_access.sql
-- Read-only. Run against the target database BEFORE the migration and keep the output.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/ops/20261203120000_preflight.sql
--
-- Every count must be zero for the checks marked MUST BE ZERO. The inventory counts are
-- recorded so the rollback decision has evidence behind it.

\echo '== Inventory: enrollments and logbooks =='
SELECT status, count(*) AS enrollments
FROM public.training_enrollments
GROUP BY status
ORDER BY status;

SELECT i.status AS instance_status, count(*) AS instances
FROM public.logbook_instances i
GROUP BY i.status
ORDER BY i.status;

SELECT count(*) AS saved_logbook_states FROM public.logbook_html_states;

\echo '== MUST BE ZERO: enrollments missing a field the new kind check requires =='
SELECT count(*) AS mentored_rows_missing_required_fields
FROM public.training_enrollments e
WHERE e.source_application_id IS NULL
   OR e.mentor_profile_id IS NULL
   OR e.offering_id IS NULL
   OR e.slot_id IS NULL
   OR e.starts_at IS NULL
   OR e.ends_at IS NULL;

\echo '== MUST BE ZERO: ownership drift (an instance without an enrollment, or an enrollment without an instance) =='
SELECT count(*) AS instances_without_enrollment
FROM public.logbook_instances i
LEFT JOIN public.training_enrollments e ON e.id = i.enrollment_id
WHERE e.id IS NULL;

SELECT count(*) AS enrollments_without_instance
FROM public.training_enrollments e
LEFT JOIN public.logbook_instances i ON i.enrollment_id = e.id
WHERE i.id IS NULL;

\echo '== MUST BE ZERO: duplicate template versions per template (registry seed depends on one row per path) =='
SELECT count(*) AS duplicate_paths
FROM (
  SELECT tv.template_definition ->> 'html_path' AS path
  FROM public.logbook_template_versions tv
  WHERE tv.template_definition ->> 'renderer' = 'HTML'
  GROUP BY 1
  HAVING count(DISTINCT tv.template_id) > 1
) duplicates;

\echo '== Inventory: the HTML runtime paths the migration will register =='
SELECT tv.template_definition ->> 'html_path' AS html_path,
       t.slug AS template_slug,
       s.slug AS specialty_slug,
       tv.status,
       tv.is_assignable,
       t.is_active
FROM public.logbook_template_versions tv
JOIN public.logbook_templates t ON t.id = tv.template_id
JOIN public.specialties s ON s.id = t.specialty_id
WHERE tv.template_definition ->> 'renderer' = 'HTML'
ORDER BY s.slug;

\echo '== Inventory: specialties with no HTML template (cannot be opened to trainees yet) =='
SELECT s.slug, s.name_en, s.is_active
FROM public.specialties s
WHERE NOT EXISTS (
  SELECT 1
  FROM public.logbook_templates t
  JOIN public.logbook_template_versions tv ON tv.template_id = t.id
  WHERE t.specialty_id = s.id
    AND tv.template_definition ->> 'renderer' = 'HTML'
)
ORDER BY s.slug;

\echo '== Inventory: specialties already open to trainees (published and assignable) =='
SELECT s.slug, tv.version_number, tv.published_at
FROM public.logbook_template_versions tv
JOIN public.logbook_templates t ON t.id = tv.template_id
JOIN public.specialties s ON s.id = t.specialty_id
WHERE tv.status = 'PUBLISHED' AND tv.is_assignable = true
ORDER BY s.slug;
