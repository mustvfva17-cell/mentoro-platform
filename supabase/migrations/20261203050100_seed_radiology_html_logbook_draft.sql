-- Register Radiology as a private HTML template draft for the central admin review queue.
-- The roadmap was drafted by MENTORO engineering from the RCOphth undergraduate curriculum and the
-- ICO residency curriculum section list. It is not clinician-reviewed: publication and trainee
-- assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('radiology', 'Radiology', 'الأشعة', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'radiology-html',
  'Radiology Logbook',
  'MENTORO Radiology runtime with 112 roadmap items, 8 emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending ophthalmologist clinical review.',
  false
FROM public.specialties s
WHERE s.slug = 'radiology'
ON CONFLICT (slug) DO NOTHING;

DO $seed_radiology$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'radiology-html'
    AND s.slug = 'radiology';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'radiology-html') THEN
      RAISE EXCEPTION 'The radiology-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Radiology specialty row';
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
        'html_path', '/logbooks/radiology/index.html',
        'source', 'MENTORO engineering draft from the the Royal College of Radiologists Clinical Radiology Curriculum (update 15 May 2023), the system-based syllabus tables covering breast, cardiac, thoracic, gastrointestinal, genitourinary, head and neck, musculoskeletal, neuroradiology, paediatric, vascular and interventional, and nuclear medicine (no official course logbook source) (no official course logbook source)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: consultant radiologist review of Tier, Depth, Frequency, procedural expectations and emergency prompts is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: drafted by MENTORO engineering from the the Royal College of Radiologists Clinical Radiology Curriculum (update 15 May 2023), the system-based syllabus tables covering breast, cardiac, thoracic, gastrointestinal, genitourinary, head and neck, musculoskeletal, neuroradiology, paediatric, vascular and interventional, and nuclear medicine (no official course logbook source); there is no official course logbook behind it. An ophthalmologist must review the roadmap items, tiers, depth, frequency, examination technique, procedures and the eight emergency prompts before publication. Emergency prompts are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_radiology$;
