-- Register Ophthalmology (student) as a private HTML template draft for the central admin review queue.
-- The roadmap was drafted by MENTORO engineering from standard undergraduate ophthalmology curricula.
-- It is not clinician-reviewed: publication and trainee assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('ophthalmology-student', 'Ophthalmology (Student)', 'طب العيون (للطلاب)', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'ophthalmology-student-html',
  'Ophthalmology (Student) Clinical Logbook',
  'MENTORO Ophthalmology (student) runtime with 141 roadmap items, six emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending ophthalmology clinical review.',
  false
FROM public.specialties s
WHERE s.slug = 'ophthalmology-student'
ON CONFLICT (slug) DO NOTHING;

DO $seed_ophthalmology_student$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'ophthalmology-student-html'
    AND s.slug = 'ophthalmology-student';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'ophthalmology-student-html') THEN
      RAISE EXCEPTION 'The ophthalmology-student-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Ophthalmology (student) specialty row';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.logbook_template_versions
    WHERE template_id = v_template_id AND version_number = 1
  ) THEN
    INSERT INTO public.logbook_template_versions (
      template_id, version_number, status, is_assignable, schema_definition,
      template_definition, source_notes
    ) VALUES (
      v_template_id,
      1,
      'DRAFT',
      false,
      '{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","additionalProperties":false}'::jsonb,
      jsonb_build_object(
        'renderer', 'HTML',
        'html_path', '/logbooks/ophthalmology-student/index.html',
        'source', 'MENTORO engineering draft from standard undergraduate ophthalmology curricula (no official course logbook source)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: ophthalmologist review of Tier, Depth, Frequency, examination and procedural skills, emergency prompts and local scope-of-practice wording is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: drafted by MENTORO engineering from standard undergraduate ophthalmology curricula; there is no official course logbook behind it. An ophthalmologist must review the roadmap items, tiers, depth, frequency, examination technique, procedures (otoscopy, anterior rhinoscopy, throat and neck examination, tuning-fork tests, epistaxis first aid, nasal packing and tracheostomy care) and the six emergency prompts before publication. Emergency prompts are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_ophthalmology_student$;
