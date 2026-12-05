-- Merge the two MENTORO ophthalmology drafts into one specialty, on the owner's instruction of 2026-12-05.
--
-- ophthalmology-student is the single ophthalmology specialty from here on: its catalogue absorbs the
-- sixteen clinical-draft items that had no counterpart (157 roadmap items in total) and it is published
-- for trainee assignment. ophthalmology-clinical is archived with the same three flags used for the
-- college copy on the same day: specialty inactive, template inactive, runtime disabled. No rows are
-- deleted, and its catalogue stays in the repository as source material.
--
-- The owner's own enrollment and logbook instance sat on the clinical draft; they are carried over to the
-- merged specialty rather than cleared, because the clinical instance holds no entries and no saved state.

-- 1. One clean display name: there is no second ophthalmology specialty left to distinguish it from.
UPDATE public.specialties
SET name_en = 'Ophthalmology',
    name_ar = 'طب العيون'
WHERE slug = 'ophthalmology-student';

-- 2. Publish the merged catalogue.
UPDATE public.logbook_templates
SET title = 'Ophthalmology Clinical Logbook',
    description = 'MENTORO Ophthalmology runtime with 157 roadmap items, six emergency templates, session/case/procedure records, reflection, and mentor review. Merged from the student and clinical engineering drafts on 2026-12-05; clinical review of the roadmap is still outstanding.',
    is_active = true
WHERE slug = 'ophthalmology-student-html';

UPDATE public.logbook_template_versions AS v
SET status = 'PUBLISHED',
    is_assignable = true,
    roadmap_total = c.total,
    published_at = COALESCE(v.published_at, now())
FROM public.logbook_templates t,
     (VALUES ('/logbooks/ophthalmology-student/index.html', 157)) AS c(path, total)
WHERE t.id = v.template_id
  AND t.slug = 'ophthalmology-student-html'
  AND v.version_number = 1
  AND v.template_definition ->> 'html_path' = c.path;

UPDATE public.logbook_runtimes
SET is_enabled = true
WHERE html_path = '/logbooks/ophthalmology-student/index.html';

-- 3. Carry the owner's enrollment and its instance over to the merged specialty.
UPDATE public.logbook_instances AS li
SET template_version_id = sv.id
FROM public.training_enrollments AS en
JOIN public.specialties AS s ON s.id = en.specialty_id
JOIN public.logbook_templates AS st ON st.slug = 'ophthalmology-student-html'
JOIN public.logbook_template_versions AS sv ON sv.template_id = st.id AND sv.version_number = 1
WHERE li.enrollment_id = en.id
  AND s.slug = 'ophthalmology-clinical';

UPDATE public.training_enrollments AS en
SET specialty_id = merged.specialty_id,
    template_version_id = merged.version_id
FROM public.specialties AS s,
     (SELECT sp.id AS specialty_id, sv.id AS version_id
        FROM public.specialties sp
        JOIN public.logbook_templates t ON t.specialty_id = sp.id AND t.slug = 'ophthalmology-student-html'
        JOIN public.logbook_template_versions sv ON sv.template_id = t.id AND sv.version_number = 1
       WHERE sp.slug = 'ophthalmology-student') AS merged
WHERE s.id = en.specialty_id
  AND s.slug = 'ophthalmology-clinical';

-- 4. Archive the clinical draft: the three flags, nothing deleted.
UPDATE public.specialties
SET is_active = false
WHERE slug = 'ophthalmology-clinical';

UPDATE public.logbook_templates
SET is_active = false
WHERE slug = 'ophthalmology-clinical-html';

UPDATE public.logbook_runtimes
SET is_enabled = false
WHERE html_path = '/logbooks/ophthalmology-clinical/index.html';

-- The training-record certificate divides logged roadmap items by this total.
UPDATE public.logbook_template_versions AS v
SET roadmap_total = c.total
FROM (VALUES
  ('/logbooks/ophthalmology-student/index.html', 157)
) AS c(path, total)
WHERE v.template_definition ->> 'html_path' = c.path;
