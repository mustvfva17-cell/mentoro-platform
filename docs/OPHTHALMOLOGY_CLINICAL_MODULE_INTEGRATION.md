# Ophthalmology (Clinical) logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until an ophthalmologist reviews the roadmap.

## Why a second ophthalmology logbook exists

Two different products share the ophthalmology subject:

- `ophthalmology` (existing, unchanged by this change): the Level 5 Semester 9 faculty course logbook
  (`Ophthalmology LOGBOOK 26-27.pdf`), 49 course entries and a 3-station OSCE structure. It is the
  owner's personal copy of the faculty logbook. Its content, route, specialty row and domain stay as
  they are so every link already issued keeps working.
- `ophthalmology-clinical` (this module): a curriculum-written logbook in the same shape as the other
  Mentoro specialty logbooks, so the public Mentoro lineup carries a general ophthalmology offering
  rather than one university's course tracker.

Slug, specialty id and domain were chosen as `ophthalmology-clinical` /
`mentoro-ophthalmology-clinical.vercel.app` so no existing id, route or URL changes.

## Content

- 131 roadmap items in 13 groups (Core 80, Expanded 37, Advanced 14), 8 emergency templates, 9
  patient-journey prompts and 5 clinical-interpretation prompts.
- Drafted by MENTORO engineering from two published curricula:
  - RCOphth, *2020 Curriculum for Undergraduates and Foundation Doctors* (ophthalmology section):
    the red eye, gradual and sudden visual loss, diplopia, transient visual symptoms, the "other
    diagnoses" list, the discussion topics, and the eight required clinical skills
    (https://www.rcophth.ac.uk/wp-content/uploads/2026/07/2020-Undergraduate-curriculum.pdf).
  - International Council of Ophthalmology, *Residency Curriculum* section list (optics and
    refraction, cataract and lens, cornea and external disease, glaucoma, neuro-ophthalmology,
    oculoplastics and orbit, paediatric ophthalmology and strabismus, vitreoretinal, uveitis, ocular
    oncology, low vision, ethics) used for the subspecialty coverage and tiers
    (https://icoph.org/education/residency/).
- No course logbook, patient data or institution-specific requirement is reproduced. Emergency
  prompts are learning aids, not treatment protocols.

## Review needed before publication

1. Item selection, tier, depth and frequency for the intended learner (undergraduate to junior doctor).
2. The examination and procedural items: visual acuity, pupils, ophthalmoscopy, slit lamp, tonometry,
   fluorescein staining, lid eversion, drop instillation, irrigation, foreign-body removal, and which
   of them may be performed rather than observed.
3. The eight emergency prompts (acute angle closure, chemical injury, penetrating injury, CRAO, giant
   cell arteritis, orbital cellulitis, endophthalmitis, retinal detachment) against local pathways.
4. Consent, chaperone, photography and patient-dignity wording, including the photo rules.
5. Confirmation that the faculty course logbook stays separate and private, and that nothing in this
   module duplicates or replaces it.

## Technical integration

- `public/logbooks/ophthalmology-clinical/` — platform preview, cloud state through the origin-checked
  `postMessage` bridge.
- `vercel-logbooks/ophthalmology-clinical/` — licensed standalone project root (local-first, license
  wall, MENTORO Flow mobile layer, PWA shell).
- Registered in `src/logbooks/module-registry.js` with `lifecycle: "draft"`; the admin license link map
  points at the standalone URL.
- Migrations `20261202120000_register_ophthalmology_clinical_html_logbook.sql` (route allowlist) and
  `20261202120100_seed_ophthalmology_clinical_html_logbook_draft.sql` (specialty row, template,
  DRAFT version).
- `scripts/check-ophthalmology-clinical-runtime.mjs` runs in `npm run check:specialty-registry` and
  `npm run build`.

## To go live (not done by this change)

1. Apply the two migrations to `mentoro-dev`, then `mentoro-prod`.
2. Create a Vercel project from this repo with root directory `vercel-logbooks/ophthalmology-clinical`
   and the same environment variables as the other standalone logbooks (`SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY`).
3. Clinical review, then publish the template version from the admin workspace and issue licenses with
   specialty `ophthalmology-clinical`.
