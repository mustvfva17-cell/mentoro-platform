# Emergency Medicine module integration

- Registry: `src/specialties/emergency-medicine/manifest.js`, lifecycle `draft`, renderer `HTML`, path `/logbooks/emergency-medicine/index.html`.
- Trees: `public/logbooks/emergency-medicine/` (platform) and `vercel-logbooks/emergency-medicine/` (licensed standalone). Both serve the same `content.json`.
- Content: 144 roadmap items in 17 groups, tiers Core 74 / Expanded 62 / Advanced 8, 74 Core guide cards, 28 emergency templates. Per-item provenance (source lines, IFEM outcome, exposure floors) is kept in `content.json` under `items`, `defaults`, `leftOutNoSource` and `guideCards`.
- Contract: `scripts/check-emergency-medicine-runtime.mjs` (run by `npm run build` and `npm run check:specialty-registry`).
- Migrations: `20261203160000_register_emergency_medicine_html_logbook.sql` appends the route to every allowlist; `20261203160100_seed_emergency_medicine_html_logbook_draft.sql` creates the specialty row and a `DRAFT`, non-assignable template version.
- Status: not clinician-reviewed. Publication and trainee assignment stay separate, guarded admin decisions.
