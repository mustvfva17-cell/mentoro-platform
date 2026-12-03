-- Register Endocrinology & Diabetes as a private HTML template draft for the central admin review queue.
-- The roadmap was drafted by MENTORO engineering from the RCOphth undergraduate curriculum and the
-- ICO residency curriculum section list. It is not clinician-reviewed: publication and trainee
-- assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('endocrinology-and-diabetes', 'Endocrinology & Diabetes', 'الغدد الصماء والسكري', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'endocrinology-and-diabetes-html',
  'Endocrinology & Diabetes Logbook',
  'MENTORO Endocrinology & Diabetes runtime with 83 roadmap items, 8 emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending ophthalmologist clinical review.',
  false
FROM public.specialties s
WHERE s.slug = 'endocrinology-and-diabetes'
ON CONFLICT (slug) DO NOTHING;

DO $seed_endocrinology_and_diabetes$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'endocrinology-and-diabetes-html'
    AND s.slug = 'endocrinology-and-diabetes';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'endocrinology-and-diabetes-html') THEN
      RAISE EXCEPTION 'The endocrinology-and-diabetes-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Endocrinology & Diabetes specialty row';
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
        'html_path', '/logbooks/endocrinology-and-diabetes/index.html',
        'source', 'MENTORO engineering draft from the the JRCPTB Curriculum for Endocrinology and Diabetes Mellitus Training (2022), its scope of practice, dynamic testing and capabilities in practice (no official course logbook source) (no official course logbook source)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: consultant endocrinologist review of Tier, Depth, Frequency, procedural expectations and emergency prompts is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: drafted by MENTORO engineering from the the JRCPTB Curriculum for Endocrinology and Diabetes Mellitus Training (2022), its scope of practice, dynamic testing and capabilities in practice (no official course logbook source); there is no official course logbook behind it. An ophthalmologist must review the roadmap items, tiers, depth, frequency, examination technique, procedures and the eight emergency prompts before publication. Emergency prompts are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_endocrinology_and_diabetes$;
