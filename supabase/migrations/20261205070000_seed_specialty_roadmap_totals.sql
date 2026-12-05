-- The specialty logbook templates created by the 20261129-20261203 registrations arrived
-- after 20261204060000_add_training_record_certificates.sql had already copied the roadmap
-- denominators in, so those rows were left with a NULL roadmap_total and their certificates
-- had no denominator to divide by.
--
-- The numbers below are the same ones 20261204060000 carries, and both are kept honest by
-- scripts/check-curriculum-roadmap-totals.mjs, which compares every seeded value with the
-- trackable roadmap items in public/logbooks/<slug>/content.json. Trackable and total are
-- identical for all of these trees; where they differ the check fails rather than guessing.
--
-- Data only: no function, schema or policy change. Idempotent.
UPDATE public.logbook_template_versions AS v
SET roadmap_total = c.total
FROM (VALUES
  ('/logbooks/dermatology/index.html', 117),
  ('/logbooks/emergency-medicine/index.html', 144),
  ('/logbooks/endocrinology-and-diabetes/index.html', 83),
  ('/logbooks/ent/index.html', 175),
  ('/logbooks/hematology/index.html', 78),
  ('/logbooks/infectious-diseases/index.html', 91),
  ('/logbooks/nephrology/index.html', 99),
  ('/logbooks/pediatric-surgery/index.html', 140),
  ('/logbooks/psychiatry/index.html', 123),
  ('/logbooks/pulmonology/index.html', 87),
  ('/logbooks/radiology/index.html', 112),
  ('/logbooks/rheumatology/index.html', 71),
  ('/logbooks/urology/index.html', 146)
) AS c(path, total)
WHERE v.template_definition ->> 'html_path' = c.path
  AND v.roadmap_total IS DISTINCT FROM c.total;
