-- Register Emergency Medicine as a private HTML template draft for the central admin review queue.
-- The roadmap comes from a sourced curriculum (generation 2) with per-item provenance kept in
-- public/logbooks/emergency-medicine/content.json. It is not clinician-reviewed: publication and
-- trainee assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('emergency-medicine', 'Emergency Medicine', 'طب الطوارئ', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'emergency-medicine-html',
  'Emergency Medicine Logbook',
  'MENTORO Emergency Medicine runtime with 144 roadmap items in 17 groups, 74 guide cards, 28 emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending consultant emergency physician review.',
  false
FROM public.specialties s
WHERE s.slug = 'emergency-medicine'
ON CONFLICT (slug) DO NOTHING;

DO $seed_emergency_medicine$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'emergency-medicine-html'
    AND s.slug = 'emergency-medicine';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'emergency-medicine-html') THEN
      RAISE EXCEPTION 'The emergency-medicine-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Emergency Medicine specialty row';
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
        'html_path', '/logbooks/emergency-medicine/index.html',
        'source', 'MENTORO engineering draft from a sourced emergency medicine curriculum, generation 2, with per-item provenance retained (source lines, IFEM outcome, exposure floors)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: consultant emergency physician review of Tier, Depth, Frequency, procedural expectations and emergency prompts is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: sourced emergency medicine curriculum, generation 2 (144 items in 17 groups), prepared 2026-12-01; every item keeps its provenance in content.json. The roadmap is not clinician-reviewed. A consultant in emergency medicine must review the roadmap items, tiers, depth, frequency, procedures and the 28 emergency templates before publication. Emergency templates are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_emergency_medicine$;
