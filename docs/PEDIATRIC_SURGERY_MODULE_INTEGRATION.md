# Pediatric Surgery logbook (draft, pending clinical review)

Status: DRAFT. Not assignable to trainees. Nothing user-facing until a paediatric surgeon reviews the roadmap.

- Roadmap drafted by MENTORO engineering from the Intercollegiate Surgical Curriculum Programme (ISCP) Paediatric Surgery Curriculum, version 2, October 2026: the appendix 2 syllabus topics, the appendix 3 critical conditions and the appendix 4 index procedures (https://www.iscp.ac.uk/media/1570/paediatric-surgery-curriculum-version-2-october-2026.pdf).
- The ISCP curriculum describes the knowledge and technical levels expected at each training phase. This logbook uses those topics as the exposure catalogue and marks the phase-4 (core) topics as Core, the developing topics as Expanded, and the specialist-centre procedures as Advanced. Depth and frequency are engineering estimates of what an undergraduate or junior doctor can realistically reach and must be reviewed.
- Emergency prompts are learning aids, not treatment protocols.
- No course logbook, patient data or institution-specific requirement is reproduced.

## Review needed before publication
1. Item selection, tier, depth and frequency for the intended learner (undergraduate to junior doctor), including which operative items are observation-only.
2. The eight emergency prompts against local pathways.
3. Consent, chaperone, photography and child-safeguarding wording, including the photo rules.
4. Confirmation that the logbook is not presented as a substitute for the ISCP portfolio.

## Technical integration
- `public/logbooks/pediatric-surgery/` platform preview through the origin-checked bridge; `vercel-logbooks/pediatric-surgery/` licensed standalone project root.
- Registered in `src/logbooks/module-registry.js` with `lifecycle: "draft"`; the admin license link map points at the standalone URL.
- Two migrations: route allowlist registration and the DRAFT specialty/template seed.
