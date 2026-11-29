# Gastroenterology & Hepatology logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until a gastroenterologist or hepatologist reviews the roadmap.

- Roadmap: 145 items in 14 groups (Core 77, Expanded 46, Advanced 22), 6 emergency templates, 9 patient-journey and 5 interpretation prompts. Drafted by MENTORO engineering from standard undergraduate gastroenterology and hepatology curricula, with Egyptian endemic disease (hepatitis C and B, schistosomiasis) included. There is no official course logbook behind it.
- Review needed: item selection, tier, depth, frequency, examination and procedural skills (cannulation, nasogastric tube, paracentesis, observed endoscopy), and the six emergency prompts. Emergency prompts are learning aids, not treatment protocols.
- Runtime: same structure as Orthopedics and Cardiology (public/logbooks/gastroenterology and vercel-logbooks/gastroenterology), license runtime, the MENTORO Flow mobile layer and device-only photo attachments included.

## To go live (not done by this change)
1. Apply the Orthopedics migrations first if they are not applied yet, then 20261129220000 (route allowlist, needs the Orthopedics route in place) and 20261129220100 (specialty row `gastroenterology`, template `gastroenterology-html`, draft version) to mentoro-dev, then mentoro-prod.
2. Create a Vercel project from this repo with root directory `vercel-logbooks/gastroenterology` and the same environment variables as the other standalone logbooks (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, as in api/license/config.mjs).
3. Add the project URL to STANDALONE_LOGBOOK_URLS in src/admin-workspace.js (key `gastroenterology`).
4. Clinical review, then publish the template version from the admin workspace and issue licenses with specialty `gastroenterology`.
