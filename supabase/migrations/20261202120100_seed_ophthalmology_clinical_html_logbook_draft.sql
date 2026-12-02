-- Register Ophthalmology (Clinical) as a private HTML template draft for the central admin review queue.
-- The roadmap was drafted by MENTORO engineering from the RCOphth undergraduate curriculum and the
-- ICO residency curriculum section list. It is not clinician-reviewed: publication and trainee
-- assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('ophthalmology-clinical', 'Ophthalmology (Clinical)', 'طب العيون (المنهج السريري)', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'ophthalmology-clinical-html',
  'Ophthalmology Clinical Logbook',
  'MENTORO Ophthalmology (clinical curriculum) runtime with 131 roadmap items, eight emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending ophthalmologist clinical review.',
  false
FROM public.specialties s
WHERE s.slug = 'ophthalmology-clinical'
ON CONFLICT (slug) DO NOTHING;

DO $seed_ophthalmology_clinical$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'ophthalmology-clinical-html'
    AND s.slug = 'ophthalmology-clinical';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'ophthalmology-clinical-html') THEN
      RAISE EXCEPTION 'The ophthalmology-clinical-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Ophthalmology (Clinical) specialty row';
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
        'html_path', '/logbooks/ophthalmology-clinical/index.html',
        'source', 'MENTORO engineering draft from the RCOphth 2020 undergraduate curriculum and the ICO residency curriculum section list (no official course logbook source)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: ophthalmologist review of Tier, Depth, Frequency, examination technique, procedures and emergency prompts is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: drafted by MENTORO engineering from the RCOphth 2020 Curriculum for Undergraduates and Foundation Doctors and the ICO Residency Curriculum section list; there is no official course logbook behind it. An ophthalmologist must review the roadmap items, tiers, depth, frequency, examination technique, procedures and the eight emergency prompts before publication. Emergency prompts are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_ophthalmology_clinical$;
