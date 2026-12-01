---
name: mentoro-repo-rules
description: Rules for changing the mentoro-platform repo. Use before editing logbooks (public/logbooks, vercel-logbooks), licensing (api/license, supabase/functions/mentoro-license, license-runtime), migrations, vercel.json, CI, or before merging or deploying anything.
---

# MENTORO repo rules

Each rule below was checked against the repo when this file was written. If code and rule disagree, trust the code and fix this file.

## Never patient data
Logbooks must not receive patient-identifying information. Keep the "do not enter patient-identifying information" notices (search `patient-identifying` in `public/logbooks` and `vercel-logbooks`). Use invented, clearly fake data in tests and fixtures.

## Two logbook trees
- `public/logbooks/<slug>/` is the integrated logbook shown inside the platform. It saves to the cloud through an origin-checked postMessage bridge.
- `vercel-logbooks/<slug>/` is the licensed standalone a trainee receives. It is local-first behind a license wall. Each folder is its own Vercel project root with its own `api/license/config.mjs` and `vercel.json`.
- Slugs: `anesthesia-icu`, `cardiology`, `general-surgery`, `medical-oncology`, `neurology`, `ophthalmology`, `orthopedics`, `pediatrics`. The database slug for anaesthesia is `anaesthesia-critical-care`; the license form and admin link map use that one.
- Slugs: `anesthesia-icu`, `cardiology`, `general-surgery`, `medical-oncology`, `neurology`, `ophthalmology`, `gastroenterology`, `obgyn`, `ent`, `ophthalmology-student` (student-facing; the college `ophthalmology` copy is separate and untouched), `pediatrics`. The database slug for anaesthesia is `anaesthesia-critical-care`; the license form and admin link map use that one.

## Parity guards (run by `npm run check:contracts`, which CI runs)
- `scripts/check-logbook-ui-parity.mjs`: for the four multi-file logbooks, `style.css` and `content.json` are identical in both trees; for general-surgery, medical-oncology and pediatrics the first `<style>` block of `index.html` is identical. The interface may differ only in the storage layer (bridge vs license and local storage).
- `scripts/check-logbook-copies-in-sync.mjs`: byte-identical copies of `license-runtime.js` and `license.css` (cardiology, neurology, ophthalmology, anesthesia-icu standalones plus the public copies), the mirrored `style.css`, `content.json` and logo, the `headers` section of every `vercel.json`, and every `api/license/config.mjs`. Change one copy, change all, in one PR.
- `app.js` and `index.html` differ on purpose between the trees (bridge boot vs licensed boot). A logic fix in a logbook's `app.js` usually has to be made in both trees. Check both before saying a bug is fixed.
- The platform `vercel.json` has the shared `headers` plus its own `crons` (keep-alive). Standalone projects must not have `crons`.
- Cloud-save behaviour is covered by `scripts/test-logbook-bridge-reload.mjs <slug>`. Never weaken a test assertion to make it pass.

## Licensing
- One `license-runtime.js` implementation. Licenses are stored as a SHA-256 hash plus a short hint. The full key is shown once at issue.
- Device limit: a new license starts at 1 device (`defaults.deviceLimit` in `supabase/functions/mentoro-license/index.ts`, enforced by `scripts/check-single-device-license.mjs`). Migration `20261129120000_license_admin_controls.sql` lets an admin set 1 to 10 per license. Before you rely on that, check that the migration is applied to the project in use. The repo cannot tell you.
- The recoverable key exists only if the function has `LICENSE_KEY_ENC_SECRET`. Without it keys stay hash-only and "View key" must say so and offer Reissue.
- Admin actions go through the function's admin role check and write `logbook_license_audit`. A user delete is refused if records still point at the user.

## Migrations
- Files in `supabase/migrations/` are named `YYYYMMDDHHMMSS_name.sql` with unique versions and unique contents. `npm run check:migrations` enforces it. Never edit a migration that may be applied; add a new one.
- Merging a migration does not apply it. Applying needs Supabase access, and rollback-only tests live in `supabase/tests/`.

## Supabase projects
- Production is `mentoro-prod` (ref `lyrptruumedvrqaufmbu`). Development is `mentoro-dev` (ref `ocsgokwtfwhgeintsokr`, see `docs/IMPLEMENTATION_STATUS.md`). No dev URL or key ships in code; a Preview that should use Development must set its own environment variables in Vercel.
- The browser reads `VITE_SUPABASE_*`. `api/license/admin.js` prefers `VITE_*` then `SUPABASE_*`; `api/license/config.js` prefers `SUPABASE_*` then `VITE_*`, the standalone `config.mjs` reads `SUPABASE_*` only; `api/keepalive.js` touches both. Both sets in a Vercel environment must point at the same project. Do not edit Vercel environment variables without the owner's go-ahead.
- `api/keepalive.js` runs daily from `vercel.json` crons and touches every configured project so a free project does not pause.

## Merging and deploying
- Open a PR, wait for the PR-head CI check named `build` to pass, then merge with a merge commit. Do not merge on a red or missing check. Never print or commit tokens.
- Deploy reality (from the owner, not checkable in the repo): Vercel auto-deploy from Git is currently disabled, the Hobby plan caps at 100 deploys a day, and a deploy needs a deploy hook or a manual trigger. After merging, confirm the live site serves the new commit before saying it is live.
- A standalone Vercel project builds only when a commit touches its folder under `vercel-logbooks/<slug>/`.
