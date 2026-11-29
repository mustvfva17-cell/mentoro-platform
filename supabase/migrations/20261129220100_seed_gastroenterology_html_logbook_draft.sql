-- Register Gastroenterology & Hepatology as a private HTML template draft for the central admin review queue.
-- The roadmap was drafted by MENTORO engineering from standard undergraduate gastroenterology curricula.
-- It is not clinician-reviewed: publication and trainee assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('gastroenterology', 'Gastroenterology & Hepatology', 'جراحة العظام', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'gastroenterology-html',
  'Gastroenterology & Hepatology Clinical Logbook',
  'MENTORO Gastroenterology & Hepatology runtime with 145 roadmap items, six emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending gastroenterology and hepatology clinical review.',
  false
FROM public.specialties s
WHERE s.slug = 'gastroenterology'
ON CONFLICT (slug) DO NOTHING;

DO $seed_gastroenterology$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'gastroenterology-html'
    AND s.slug = 'gastroenterology';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'gastroenterology-html') THEN
      RAISE EXCEPTION 'The gastroenterology-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Gastroenterology & Hepatology specialty row';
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
        'html_path', '/logbooks/gastroenterology/index.html',
        'source', 'MENTORO engineering draft from standard undergraduate gastroenterology curricula (no official course logbook source)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: gastroenterologist or hepatologist review of Tier, Depth, Frequency, examination and procedural skills, emergency prompts and local scope-of-practice wording is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: drafted by MENTORO engineering from standard undergraduate gastroenterology and hepatology curricula; there is no official course logbook behind it. A gastroenterologist or hepatologist must review the roadmap items, tiers, depth, frequency, examination technique, procedures (cannulation, nasogastric tube, paracentesis, observed endoscopy) and the six emergency prompts before publication. Emergency prompts are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_gastroenterology$;
