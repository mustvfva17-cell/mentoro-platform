# Ear, Nose & Throat logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until an ENT (otolaryngology) specialist reviews the roadmap.

- Roadmap: 175 items in 12 groups (Core 96, Expanded 67, Advanced 12), 6 emergency templates, 9 patient-journey and 5 interpretation prompts. Drafted by MENTORO engineering from standard undergraduate ENT curricula. There is no official course logbook behind it.
- Review needed: item selection, tier, depth, frequency, examination and procedural skills (otoscopy, rhinoscopy, throat and neck examination, tuning-fork tests, epistaxis first aid, nasal packing, tracheostomy care) and the six emergency prompts (epistaxis, airway obstruction and stridor, peritonsillar abscess and deep neck infection, foreign bodies, sudden sensorineural hearing loss, complications of sinusitis). Emergency prompts are learning aids, not treatment protocols.
- Runtime: same structure as the other multi-file logbooks (public/logbooks/ent and vercel-logbooks/ent), license runtime, MENTORO Flow mobile layer, logo header and device-only photo attachments with the identifier warning.
- Patient-journey prompts attach to the last group (`imaging`).

## To go live (not done by this change)
1. Apply the earlier specialty migrations first (Orthopedics, Gastroenterology, Obstetrics & Gynecology), then 20261129240000 (route allowlist, anchored on the OB/GYN route) and 20261129240100 (specialty `ent`, template `ent-html`, draft version) to mentoro-dev, then mentoro-prod.
2. Create a Vercel project from this repo with root directory `vercel-logbooks/ent` and the same environment variables as the other standalone logbooks (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, as in api/license/config.mjs).
3. Add the project URL to STANDALONE_LOGBOOK_URLS in src/admin-workspace.js (key `ent`).
4. Clinical review, then publish the template version from the admin workspace and issue licenses with specialty `ent`.
