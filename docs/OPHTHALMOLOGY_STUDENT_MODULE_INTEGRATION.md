# Ophthalmology logbook (the single ophthalmology specialty)

Status: PUBLISHED as the only ophthalmology specialty since 2026-12-05, when the separate clinical draft was archived and its advanced items were folded in here. Clinical review of the roadmap is still outstanding.

This is the student-facing ophthalmology logbook, slug `ophthalmology-student`. It is separate from the college-based `ophthalmology` logbook (the user's personal copy for the college), which keeps its own URL, files and slug and is not changed or listed by this module.

- Roadmap: 157 items in 10 groups, 6 emergency templates (acute angle closure, chemical eye injury, sudden painless loss of vision, painful red eye with reduced vision, penetrating eye injury, orbital cellulitis), 9 patient-journey and 5 interpretation prompts. Drafted by MENTORO engineering from standard undergraduate ophthalmology curricula. There is no official course logbook behind it.
- Covers red eye, vision loss, glaucoma, uveitis, trauma, squint, diabetic eye, acute angle closure and chemical burn, plus examination skills, eyelids and orbit, cornea, lens and retina, neuro-ophthalmology and paediatric eye.
- Review needed: item selection, tier, depth, frequency, examination and procedural skills (visual acuity, pupils, fluorescein, tonometry, ophthalmoscopy, eye irrigation, eye shield) and the six emergency prompts. The "minimums" in content.json are provisional counts.
- Runtime: same structure as the other multi-file logbooks (public/logbooks/ophthalmology-student and vercel-logbooks/ophthalmology-student), license runtime, MENTORO Flow layer (roadmap links, x of y, rotation summary), logo header and device-only photo attachments with the identifier warning.
- Patient-journey prompts attach to the last group (`systemic`).

## To go live (not done by this change)
1. Apply 20261129250000 (route allowlist, anchored on the ENT route) and 20261129250100 (specialty `ophthalmology-student`, template `ophthalmology-student-html`, draft version) to mentoro-dev, then mentoro-prod. Only after the merge round and the owner's go.
2. Create a Vercel project from this repo with root directory `vercel-logbooks/ophthalmology-student` and the same environment variables as the other standalone logbooks (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, as in api/license/config.mjs).
3. Add the project URL to STANDALONE_LOGBOOK_URLS in src/admin-workspace.js (key `ophthalmology-student`). Never reuse the `ophthalmology` key.
4. Clinical review, then publish the template version from the admin workspace and issue licenses with specialty `ophthalmology-student`.
