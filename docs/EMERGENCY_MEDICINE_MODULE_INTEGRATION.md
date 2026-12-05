# Emergency Medicine module integration

- Registry: `src/specialties/emergency-medicine/manifest.js`, lifecycle `draft`, renderer `HTML`, path `/logbooks/emergency-medicine/index.html`.
- Trees: `public/logbooks/emergency-medicine/` (platform) and `vercel-logbooks/emergency-medicine/` (licensed standalone). Both serve the same `content.json`.
- Content: 144 roadmap items in 17 groups, tiers Core 74 / Expanded 62 / Advanced 8, 74 Core guide cards, 28 emergency templates. Per-item provenance (source lines, IFEM outcome, exposure floors) is kept in `content.json` under `items`, `defaults`, `leftOutNoSource` and `guideCards`.
- Contract: `scripts/check-emergency-medicine-runtime.mjs` (run by `npm run build` and `npm run check:specialty-registry`).
- Migrations: `20261203160000_register_emergency_medicine_html_logbook.sql` appends the route to every allowlist; `20261203160100_seed_emergency_medicine_html_logbook_draft.sql` creates the specialty row and a `DRAFT`, non-assignable template version.
- Status: not clinician-reviewed. Publication and trainee assignment stay separate, guarded admin decisions.

## Empty by design

- `patientJourney` and `clinicalInterpretation` are empty arrays on purpose. The content agent never authored them for emergency medicine, the guide cards have no field for them, and the sourced curriculum has no equivalent, so filling them would mean inventing clinical prompts. An authoring pass reviewed by an emergency physician is needed before they are populated. This is not a build bug.
- `tier-disagreements.json` (57 contested tier calls) is reference material for the clinical reviewer, not app content, and is not shipped in the tree.

## Template fields the app now shows

Each of the 28 templates carries `redFlags`, `ddx`, `firstSteps`, `investigations` and `verify`; 18 also carry a `specialtyNote` naming the source logbook. The emergency form renders `firstSteps` as a tick list before investigations and `verify` as a read-only note. The other logbooks' trees still need the same two fields rendered (integration notes, section 1); that is a separate cross-specialty change.

## Guide cards

The 74 Core guide cards are kept in `content.json` under `guideCards`, keyed by their exact roadmap title. No dedicated card surface exists yet in this runtime.
