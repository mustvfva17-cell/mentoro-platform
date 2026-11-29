# Obstetrics & Gynecology logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until an obstetrician-gynecologist reviews the roadmap.

- Roadmap: 177 items in 14 groups (Core 98, Expanded 63, Advanced 16), 6 emergency templates, 9 patient-journey and 5 interpretation prompts. Drafted by MENTORO engineering from standard undergraduate obstetrics and gynecology curricula. There is no official course logbook behind it.
- Review needed: item selection, tier, depth, frequency, intimate-examination and procedural skills (observed delivery, perineal suturing, speculum and pelvic examination), local legal wording on abortion care and the six emergency prompts. Emergency prompts are learning aids, not treatment protocols.
- Runtime: same structure as the other multi-file logbooks (public/logbooks/obgyn and vercel-logbooks/obgyn), license runtime, MENTORO Flow mobile layer and device-only photo attachments.
- Photo sensitivity: `<body data-photo-sensitivity="intimate">` makes the shared photo module show a stricter warning: no photos of the patient's body or intimate areas, only screens, traces, charts, specimens or equipment, consent first, identifiers covered. Other logbooks are unchanged.

## To go live (not done by this change)
1. Apply the Gastroenterology migrations first if not yet applied (and the Orthopedics ones before them), then 20261129230000 (route allowlist, anchored on the Gastroenterology route) and 20261129230100 (specialty `obgyn`, template `obgyn-html`, draft version) to mentoro-dev, then mentoro-prod.
2. Create a Vercel project from this repo with root directory `vercel-logbooks/obgyn` and the same environment variables as the other standalone logbooks (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, as in api/license/config.mjs).
3. Add the project URL to STANDALONE_LOGBOOK_URLS in src/admin-workspace.js (key `obgyn`).
4. Clinical review, then publish the template version from the admin workspace and issue licenses with specialty `obgyn`.
