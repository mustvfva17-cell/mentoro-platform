-- Register Vascular Surgery as a private HTML template draft for the central admin review queue.
-- The roadmap was drafted by MENTORO engineering from the ISCP Vascular Surgery curriculum (August 2021), its syllabus, critical conditions and key topics.
-- It is not clinician-reviewed: publication and trainee assignment remain separate, guarded decisions.
INSERT INTO public.specialties (slug, name_en, name_ar, is_active)
VALUES ('vascular-surgery', 'Vascular Surgery', 'جراحة الأوعية الدموية', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.logbook_templates (
  specialty_id, slug, title, description, is_active
)
SELECT
  s.id,
  'vascular-surgery-html',
  'Vascular Surgery Logbook',
  'MENTORO Vascular Surgery runtime with 75 roadmap items, eight emergency templates, session/case/procedure records, reflection, and mentor review. Draft pending consultant vascular surgeon clinical review.',
  false
FROM public.specialties s
WHERE s.slug = 'vascular-surgery'
ON CONFLICT (slug) DO NOTHING;

DO $seed_vascular_surgery$
DECLARE
  v_template_id uuid;
BEGIN
  SELECT t.id INTO v_template_id
  FROM public.logbook_templates t
  JOIN public.specialties s ON s.id = t.specialty_id
  WHERE t.slug = 'vascular-surgery-html'
    AND s.slug = 'vascular-surgery';

  IF v_template_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.logbook_templates WHERE slug = 'vascular-surgery-html') THEN
      RAISE EXCEPTION 'The vascular-surgery-html slug is already bound to a different specialty';
    END IF;
    RAISE EXCEPTION 'Could not resolve the Vascular Surgery specialty row';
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
        'html_path', '/logbooks/vascular-surgery/index.html',
        'source', 'MENTORO engineering draft from the ISCP Vascular Surgery curriculum (August 2021), its syllabus, critical conditions and key topics (no official course logbook source)',
        'sections', jsonb_build_array(
          'Overview','Clinical Roadmap','Sessions','Clinical Cases',
          'Procedures & Discussions','Emergency','Reflection','Mentor Review'
        ),
        'clinical_review_required', true,
        'readiness', 'DRAFT: consultant vascular surgeon review of Tier, Depth, Frequency, procedural expectations and emergency prompts is required before assignment',
        'versionLabel', 'HTML-v1'
      ),
      'Source: drafted by MENTORO engineering from the ISCP Vascular Surgery curriculum (August 2021), its syllabus, critical conditions and key topics; there is no official course logbook behind it. A consultant vascular surgeon must review the roadmap items, tiers, depth, frequency, examination technique, procedures and the eight emergency prompts before publication. Emergency prompts are learning aids, not treatment protocols.'
    );
  END IF;
END;
$seed_vascular_surgery$;

-- The training-record certificate divides logged roadmap items by this total.
UPDATE public.logbook_template_versions AS v
SET roadmap_total = c.total
FROM (VALUES
  ('/logbooks/vascular-surgery/index.html', 75)
) AS c(path, total)
WHERE v.template_definition ->> 'html_path' = c.path;
