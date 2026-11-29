# Orthopedics logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until an orthopedic surgeon reviews the roadmap.

- Roadmap: 143 items in 15 groups (Core 71, Expanded 54, Advanced 18), 6 emergency templates, 9 patient-journey and 5 interpretation prompts. Drafted by MENTORO engineering from standard undergraduate orthopedics and trauma curricula. There is no official course logbook behind it.
- Review needed: item selection, tier, depth, frequency, examination and procedural skills (splints, casts, reduction, traction, joint aspiration), and the six emergency prompts. Emergency prompts are learning aids, not treatment protocols.
- Runtime: same structure as Neurology and Cardiology (public/logbooks/orthopedics and vercel-logbooks/orthopedics), license runtime and the MENTORO Flow mobile layer included.

## To go live (not done by this change)
1. Apply migrations 20261129210000 (route allowlist) and 20261129210100 (specialty row `orthopedics`, template `orthopedics-html`, draft version) to mentoro-dev, then mentoro-prod.
2. Create a Vercel project from this repo with root directory `vercel-logbooks/orthopedics` and the same environment variables as the other standalone logbooks (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, as in api/license/config.mjs).
3. Add the project URL to STANDALONE_LOGBOOK_URLS in src/admin-workspace.js (key `orthopedics`).
4. Clinical review, then publish the template version from the admin workspace and issue licenses with specialty `orthopedics`.
