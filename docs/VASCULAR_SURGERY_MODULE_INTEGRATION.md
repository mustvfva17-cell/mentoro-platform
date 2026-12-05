# Vascular Surgery logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until a consultant vascular surgeon reviews the roadmap.

- Slug `vascular-surgery`, runtime `/logbooks/vascular-surgery/index.html`, template `vascular-surgery-html`, version 1 DRAFT and not assignable.
- Roadmap: 75 items in 10 groups, eight emergency templates, nine patient-journey and five interpretation prompts. Drafted by MENTORO engineering from the ISCP Vascular Surgery curriculum (August 2021), its syllabus, critical conditions and key topics.
- Review needed: item selection, tier, depth, frequency, examination and procedural expectations, and the eight emergency prompts.
- Runtime: the same multi-file structure as the other central HTML logbooks (public/logbooks/vascular-surgery and vercel-logbooks/vascular-surgery), license runtime, MENTORO Flow layer, logo header and device-only photo attachments with the identifier warning.
- Patient-journey prompts attach to the last group (`procedures`).

## To go live
1. Apply 20261205142000_seed_vascular_surgery_html_logbook_draft.sql (specialty, template, draft version, roadmap total) and then 20261205142100_register_vascular_surgery_html_logbook.sql (route allowlist in seven function definitions, plus the logbook runtime row, which needs the specialty row) to mentoro-dev, then mentoro-prod.
2. Clinical review, then publish the template version from the admin workspace and enrol trainees.
