-- The Ophthalmology (Student) logbook ships its own curriculum catalogue, which the
-- training-record migration 20261204060000 could not know about. The certificate divides
-- logged roadmap items by this total, so seed the row for the new catalogue here.

UPDATE public.logbook_template_versions AS v
SET roadmap_total = c.total
FROM (VALUES
  ('/logbooks/ophthalmology-student/index.html', 141)
) AS c(path, total)
WHERE v.template_definition ->> 'html_path' = c.path;
