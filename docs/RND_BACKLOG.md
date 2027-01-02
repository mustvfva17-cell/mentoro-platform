## 2026-12-09 - new accounts as a board of what is missing

He picked the lanes direction for الحسابات الجديدة. The tab is now three lanes - card waiting on
a decision, waiting on a card, incomplete profile - with one compact account per row, the card
thumbnail inline, a decision only where a card is waiting, and a WhatsApp reminder link on every
card-less account carrying his approved text, opened from his own phone (nothing is sent here).
Search and lane chips filter the rendered rows without a re-render, so the caret and the scroll
position survive. Next: the same row anatomy on the applications queue and التخصصات.

# Mentoro R&D backlog

A running record of the daily research-and-development pass on this repository, so each pass
continues from the last instead of starting over. Newest pass first. Every line is either
**fixed** (merged), **open** (found, not fixed), **proposed** (needs Mustafa's decision) or
**blocked** (needs access nobody has yet).

What a pass does:

1. Read `.agents/skills/` (repo rules, UI rules, the pinned skills) before touching anything.
2. `git pull`, read what changed since the previous pass.
3. `npm run check:migrations`, `npm run check:contracts`, `npm run build`.
4. Look for real defects: broken flows, console errors, RTL and contrast problems, dead links,
   mobile layout, broken empty states, security (an ungated logbook, a key in a bundle, a public
   table).
5. Walk the live site the way a user meets it: mentoro-portal.pages.dev, signup, the trainee
   request flow, a logbook behind the gate. Screenshots at 390 and 1440, actually looked at.
6. Run the repair and ship steps through `.agents/orchestrator/` (see `.agents/ORCHESTRATION.md`):
   the plan, the edit, an independent review and the checks all come out of one run with its own
   record. Read the run before you commit.
7. Fix what is safe and clearly right. Propose anything that changes how the product looks or
   behaves without being asked. Never merge on a red CI check.
8. Record the pass here.

Hard limits carried by every pass: no paid plans, no new Vercel deploys or Vercel project
changes, no deleting projects or repositories, never touch `mentoro-ophthalmology.vercel.app`
(Mustafa's private copy), no email or message to anyone outside the team, never put medical
content on a free model.

## Orchestration (standing, from 2026-12-08)

Mustafa's instruction on 2026-12-08: every pass runs through a multi-model orchestrator, each
model with its own job, and he sees only the final result. Built and documented on branch
`feat/orchestration`.

- `.agents/orchestrator/` is a zero-dependency Node CLI: planner, implementer, reviewer and
  verifier roles, one model each, on two free providers. Gemini (`gemini-3.5-flash-lite`, free
  tier 15 RPM / 250K TPM / 500 RPD) plans and reviews; Groq (`qwen/qwen3.8-27b`) implements and
  diagnoses. `node .agents/orchestrator/orchestrate.mjs --models` prints the inventory.
- `.agents/ORCHESTRATION.md` is the rule for every future pass, `.agents/skills/orchestration/`
  is the short version an agent loads, and `npm run check:orchestrator` (in `check:contracts`)
  keeps the wiring honest in CI.
- Every run leaves `run.json`, `events.jsonl` and `result.md` under
  `.agents/orchestrator/runs/<timestamp>/` (git-ignored). A pass quotes its run in the PR body.
- Still the pass's own job, not the pipeline's: reading `.agents/skills/`, walking the live site in
  a browser, screenshots, deciding what is safe to ship, and this file.

## Pass 1 - 2026-12-07

### Fixed (PR: see the merge commit that follows this file)

- **Touch targets below the 44 px floor** (UI rule 2) on the first screen a trainee meets, at
  390 px wide: the language button was 34 px tall, the "sign in / create account" link at the
  foot of the auth card was 31 px, and the brand link was 28 px. All three now clear 44 px.
  Found by measuring every control on the live signup page, not by eye.
- **No focus ring of our own.** `src/portal/portal.css` had no `:focus-visible` rule at all, so
  keyboard focus fell back to the browser default, which nearly disappears on the dark primary
  button. One brand ring now covers every control.
- **The tab title stayed Arabic in English mode.** `applyLang()` set `lang` and `dir` but not
  `document.title`, so a trainee using the English interface kept an Arabic title in the tab and
  the bookmark. The title now follows the language.
- **`.agents/skills/mentoro-ui-rules/SKILL.md` described an app that no longer exists** (it said
  `index.html` is `lang="en"` with no `dir` and no web font; the portal has been Arabic-first and
  RTL with Google-hosted Noto Sans Arabic and IBM Plex Sans since the redesign). The repo rule is
  "if code and rule disagree, trust the code and fix this file", so the file now describes the two
  real surfaces: the portal and the old `/workspace` app.

### Fixed, same day, after the first merge

- **The keep-alive no longer depends on Vercel.** `functions/api/keepalive.js` already did the real
  read against production from Cloudflare, but nothing called it: the only scheduled caller was
  the Vercel cron in `vercel.json`, on the host whose free-plan deploys are capped. A paused
  `mentoro-prod` would take down signup, login, the portal and every gated logbook. New
  `.github/workflows/keepalive.yml` calls `https://mentoro-portal.pages.dev/api/keepalive` every
  six hours from GitHub's own infrastructure and fails loudly on anything but HTTP 200; the body
  names the project it reached, so a dead one shows up in the run log. `scripts/check-keepalive.mjs`
  now asserts the workflow exists, is scheduled, can be dispatched by hand and calls that URL, so
  deleting it fails CI. The Vercel cron stays as a second path, not the only one.
  Checked live before writing it: the Cloudflare endpoint answers 200 with
  `{"project":"lyrptruumedvrqaufmbu.supabase.co","ok":true,"supabaseStatus":200}`.

### Checked and clean

- `npm run check:migrations`: 130 SQL files, unique versions and contents. Pass.
- `npm run check:contracts`: every guard passes, including the signup email suite. Pass.
- `npm run build`: passes; `dist` builds in under a second.
- CI on `main` (`da612ff`): the `Validate platform` and `Deploy changed logbooks` workflows are
  green. The red status on that commit is the Vercel deployment status
  ("Deployment rate limited"), not CI.
- The device gate is closed on every specialty: all 28 logbook directories under
  `public/logbooks/` answer 403 to an anonymous request, `ophthalmology` and
  `ophthalmology-clinical` 307 to the student logbook, and `shared` (two licence assets) is the
  only 200. The retired specialty hosts (`mentoro-cardiology`, `mentoro-neurology`,
  `mentoro-surgery`, `mentoro-pediatrics`) and `mentoro-platform.vercel.app` all 307 logbook
  paths back to the portal, so no logbook is reachable ungated.
- Live routes: `/`, `/workspace`, `/login`, `/signup`, `/verify`, `/verify/<code>`,
  `/admin`, `/account` and an unknown path all render (the portal is a single-page app).
  `/mentors` and `/mentors.html` 301 to `/` (the public doctors page was removed on 2026-12-06).
- The signup email guard from PR #127 works on the live site: typing `mustvfva17@gmial.com`
  and leaving the field paints the Arabic suggestion with a tappable corrected address.
- Google sign-in is wired and reaches Google's account chooser for
  `lyrptruumedvrqaufmbu.supabase.co` (the Google provider is enabled in Supabase).
- The certificate verification page says "no record with this code" for an unknown code, in
  Arabic and English, instead of failing silently.
- No missing RPC: all 33 `supabase.rpc(...)` names used in `src/` exist as functions in
  `supabase/migrations/` (`public.*` or `app_private.*`).
- No untranslated string: the `ar` and `en` tables in `src/portal/main.js` hold the same keys.

### Open findings (found, not fixed)

1. **The same connection error is shown twice** on a first paint where Supabase cannot be
   reached: once in the dashed empty-state card, once in the toast. It is the state a trainee
   would meet if the free Supabase project ever pauses. Decide which one to keep.
2. **Toast width at 1440 px.** The desktop rule sets `width: min(420px, calc(100vw - 48px))` and
   `inset-inline-end: 24px`, but a 1440 px render of the signed-out page shows the toast spanning
   the viewport at the bottom. Needs a measured check with the browser before it is called a bug.
3. **`public/logbooks/shared/` answers 200 anonymously.** It holds only `license-runtime.js` and
   `license.css`, so nothing private leaks, but the path is public by design of the gate's
   `shared` bypass. Worth confirming that no future asset lands there.
4. **Production Supabase migration state is unverifiable from here.** `20261207020000_guard_signup_email_address.sql`
   is in the repo; whether it is applied to `mentoro-prod` cannot be checked without Supabase
   access. The client-side half of the rule works, so a missing migration is not a user-visible
   break.
5. **The Vercel backup is on a rate-limited free plan** (`mentoro-platform.vercel.app` returns
   307/200 but its deploys fail with "more than 100 deploys a day"). It is the only host running
   `api/keepalive.js`, which is what stops `mentoro-prod` from pausing. Worth knowing if that
   project ever stops deploying.

### Decided (2026-12-07)

- **A standing synthetic test trainee on production** is approved: an obviously fake identity
  (`rnd-test@mentoro.test`, "R&D Test Trainee"), approved for one specialty, credentials in the
  vault, so every pass can walk request -> approval -> logbook -> entry end to end. No patient
  data in it, ever.
- **A long-lived Muse AI session** in the browser profile is approved; sign in again with the email
  code if it drops rather than losing the pass.

### Pass 11 (Dec 17, layout rebuild)

- **Shipped:** #179 layout rebuild (three nav groups, lead coverage metric, redesign.css layer),
  #180 fixes on top. Both verified on production at 1440/390 in Arabic and English.
- **The active nav rail is a detached bar, not a border.** As a `border-inline-start` or an inset
  box-shadow it hugged the pill's rounded corner and read as an edge clipped by the rail, and the
  two directions never looked level. A `::before` bar with `inset-block: 9px` and
  `inset-inline-start: 5px` looks identical in both directions and cannot touch either edge.
- **The Photos shortcut is a top-bar button at desktop widths.** flow.js used to append a fixed
  pill bottom-left, which is where the sidebar foot's Export / Print buttons live; moving it over
  the content put it on top of a card's Open button. It now sits next to Dark mode / العربية and
  before + Log activity. The floating pill stays for the phone layout, where the tab bar is.
- **Stylesheet order matters in this logbook.** redesign.css must load after flow.css, or the flow
  layer's `.nav-item` and `.mp-pill` rules win and the redesign silently loses.

### Proposed (needs Mustafa's decision)

- **A test trainee account on production** for exercising the request -> approval -> logbook flow
  end to end. Nothing in the pass can currently open a logbook as a trainee: the gate needs a
  launch ticket from the portal, and the portal needs an approved specialty. Either a standing
  test account he approves, or admin access for the pass, would let every future pass verify the
  core product instead of only its gates.
- **Muse AI as a second reviewer.** His Muse account has the repo checked out. Login is by email
  code, so a pass that needs it loses time; ask him whether a long-lived session or a saved
  browser profile there is acceptable.

## Pass 2 (2026-12-07, evening run)

### Shipped

- **Keepalive without Vercel** (PR #129, `2cb2866`). `.github/workflows/keepalive.yml` pings
  `https://mentoro-portal.pages.dev/api/keepalive` every six hours and fails the job on a non-200.
  `scripts/check-keepalive.mjs` now asserts the workflow exists, is scheduled, is dispatchable and
  calls that URL. Proven by dispatch run
  [47822852734](https://github.com/mustvfva17-cell/mentoro-platform/actions/runs/47822852734):
  success, endpoint 200, `{"ok":true,...,"supabaseStatus":200}`.

### The standing test trainee exists now

- Account `rnd-test@mentoro.test`, name "R&D Test Trainee", Mansoura University, fifth year,
  specialty Cardiology. Synthetic, no patient data.
- Created through the portal's own signup flow (not the Supabase user form), then confirmed the
  address with one SQL update because `.test` receives no mail, then approved the Cardiology
  request through `admin_decide_specialty_access` with the admin identity set for that single
  transaction. That produced a DIRECT enrollment and its logbook instance, the same shape the
  admin screen produces.
- Ids: auth user `98954cb7-2a49-4aa6-b160-a34bf4f9ccc1`, specialty access
  `2ae41eba-a03c-4493-a98b-511bdf68a58`, logbook instance `fe02c077-03cb-47db-b140-d63ff2076d25`.
- Credentials: vault entry "Mentoro R&D test trainee" (password is generated and not readable, by
  design). To sign in again, fill it from the vault on `mentoro-portal.pages.dev`.
- End-to-end proof: signed in as the trainee, Home showed "1 open logbook", the Cardiology card
  read Approved with 117 curriculum items, the logbook opened at
  `/logbooks/cardiology/?instance=fe02c077-03cb-47db-b140-d63ff2076d25`, and saving a session
  entry worked: Sessions went to 1, the badge changed to "Saved to secure cloud logbook" and
  Recent activity listed the entry.
- **Removal, when the pass stops needing it:** revoke the specialty access, then delete the auth
  user. Do not delete the specialty or its template.

### Open findings (found, not fixed)

6. **The "New session" dialog overflows horizontally at 1280 px.** The dialog is ~720 px wide but
   its inner content is wider, so the modal shows a horizontal scrollbar and the fields run past
   the right edge. Looks unfinished on a desktop screen.
7. **The Home greeting shows the raw email before the profile loads.** "Hello, rnd-test@mentoro.test"
   renders first and is replaced by "Hello, R&D" once data arrives. A trainee sees their own email
   address as a name for a moment.
8. **Logbooks open in a new browser tab** (`window.open`), so "Open the logbook" looks like a dead
   button in a browser that blocks popups or a user watching the current tab. Not a bug, but the
   affordance could say so.
9. **Finding 4 is now checkable.** The Supabase SQL editor is reachable from this pass, so a future
   pass can confirm whether `20261207020000_guard_signup_email_address.sql` is applied.

### New mandate from Mustafa (recorded 2026-12-07)

Every pass must also ship at least one real piece of development, not only defect repair, rotating
across the trainee experience, the logbook, the mentor side, the admin side, quality (performance,
offline, accessibility, Arabic/RTL) and new capability. Two lanes: additive and safe ships with
screenshots; anything that changes how the product works or looks goes into "Proposed" for his
decision and is not shipped unasked.

## Pass 3 (2026-12-08, morning run)

### Shipped

- **`.agents/RELEASE_CHECKLIST.md`**: the schema-before-frontend release gate, next to
  `ORCHESTRATION.md`. Written after the #131 outage where a frontend called
  `my_admin_permissions()` before production had the function. Docs only, so it did not go through
  the orchestrator; there is nothing for a reviewer model to change in a checklist.

### Answer to main's question: which Nov 30 review items are still unimplemented

Checked in the repo, not from memory. The current Mentoro logbook runtime is
`public/logbooks/<specialty>/flow.js` (block starting at the comment "MENTORO Progress: roadmap
linkage, minimum counts, mentor sign-off and the rotation summary", line ~510).

- **(a) Mentor sign-off per skill: implemented.** Carried by the MENTORO Progress block; the
  rotation view reads the mentor's decision and note. Present in every Mentoro runtime, including
  the three single-file ones (general-surgery, medical-oncology, pediatrics) where the block is
  inlined in `index.html` under `<script id="mentoro-flow-js">`.
- **(b) End-of-rotation summary: implemented.** Same `flow.js`, "Rotation summary" view plus the
  "Request final evaluation" flow (`flow.js:639-661`), reachable from the logbook sidebar.
- **(c) Cross-specialty portfolio: NOT implemented.** Nothing aggregates a trainee's work across
  specialties. The only mentions of "portfolio" are the sentence "Print or save this page as PDF for
  your portfolio" in the rotation summary intro, and the portal's "All logbooks" list, which is a
  list of separate logbooks, not a portfolio.
- **Caveat on (a) and (b):** one runtime has neither feature. `ophthalmology` runs the older
  college flow (`public/logbooks/ophthalmology/index.html` + `app.js` + `flow.js`, registered as
  `/logbooks/ophthalmology/index.html`); its `flow.js` has a Roadmap view but no MENTORO Progress
  block. `ophthalmology-student` does have it. That older runtime is the one behind his private
  mentoro-ophthalmology.vercel.app copy, so moving it onto the Mentoro runtime needs his word.

Priority order for the missing work:
1. Cross-specialty portfolio - the only item genuinely missing across the platform.
2. `ophthalmology` onto the Mentoro runtime, pending his decision because it is his private copy.

### Not started this pass, and why

- The per-mentor trainee cap and the intake/ranking/waiting list did not land. The run window is 35
  minutes; the audit answer and the release gate used it. Both remain the top of the queue.
- **Blocker for the orchestrator:** `tools vault write-file` returned a path under
  `/home/sandbox/.vault/...` that does not exist in either shell box, so the Groq and Gemini keys
  cannot reach the workspace box where `orchestrate.mjs` runs. Until that is fixed, the pipeline
  cannot run from this pass, and the release gate above is the fallback for anything that ships.

---

## Pass 4 - 2026-12-08 - Cross-specialty portfolio, data layer

### Shipped to production

- `supabase/migrations/20261208120000_add_cross_specialty_portfolio.sql` adds
  `public.get_my_portfolio()`: SECURITY DEFINER, `search_path=''`, raises `42501` when
  `auth.uid()` is null, `REVOKE ALL ... FROM PUBLIC, anon`, `GRANT EXECUTE ... TO authenticated`.
  It returns one row per enrollment of the calling trainee: specialty slug, `name_en`,
  `name_ar`, enrollment `status`, counts of sessions / cases / procedures / emergency entries,
  roadmap done and total, `last_activity` from `logbook_html_states.updated_at`, and
  `has_entries`. Plus a `totals` object. It reads only the caller's own rows, so no cross-account
  read is possible through it.
- Applied to mentoro-prod via the SQL editor (`Success. No rows returned`).

### The bug this pass found, and the fix

The first live call returned `{"totals":{...all zeros},"specialties":[]}` for the test trainee,
who demonstrably had a Cardiology enrollment, a logbook instance and a saved session. Cause:
the function filtered `te.status IN ('ACTIVE','COMPLETED')`, and that trainee's enrollment is
`CANCELLED` (it was cancelled during an earlier admin-flow test). Data was fine; the filter was
wrong for the product.

Decision: drop the status filter and return `status` per row instead. A trainee whose enrollment
was later cancelled still did the work, and silently hiding it loses their record. The portal
labels the card with the status rather than pretending it is active training.

Verified after the fix, as the test trainee:
`{"totals":{"cases":0,"sessions":1,"emergency":0,"procedures":0,"specialties":1},"specialties":[{"slug":"cardiology","status":"CANCELLED","name_en":"Cardiology","name_ar":"أمراض القلب","sessions":1,"has_entries":true,"last_activity":"2026-12-07T12:54:28Z",...}]}`

Verified unauthenticated: `ERROR: 42501: not authenticated`.

### Not done this pass

- The portal view itself (Arabic-first, totals strip, one card per specialty, honest empty state,
  print stylesheet) is not built, so there is nothing to screenshot yet and no PR. The RPC is
  live and proven; the UI is the next pass's first job.

### Standing rule from this pass

Do not apply a migration to mentoro-prod ahead of the branch that carries it. The drift does not
fail CI or the release gate (no script compares prod schema to the migrations, and the gate's
queries are name-scoped to what the frontend calls), but it breaks the invariant the gate exists
for: prod and main agree. The one real cost is a fresh project replayed from `supabase/migrations/`,
which would lack the function until the file lands. If a verification needs a function live before
its frontend is ready, merge the migration alone first and say so in the PR body.

---

## Pass 5 - 2026-12-09 - The Portfolio view

### Shipped

- `src/portal/main.js`: a Portfolio route (`#portfolio`), a fifth trainee tab, `loadPortfolio()`
  calling `get_my_portfolio()`, and `renderPortfolio()`: totals strip, one card per specialty with
  sessions / cases / procedures / emergency, curriculum progress when a roadmap exists, last saved
  activity, a status chip, an honest "nothing saved in this specialty yet" card, an empty state when
  there is no training at all, a print button, and a note that the page is the trainee's alone with
  no shareable link. Arabic and English strings for every line.
- `src/portal/portal.css`: `.pf-*` styles using the portal tokens, and a `@media print` block that
  drops the tabbar and the print button, forces white, and keeps cards from breaking across pages.
- `scripts/screenshot-portfolio.mjs`: renders the view in headless Chrome against the demo fixtures
  (vite dev + `?demo=1`), takes Arabic and English shots at 1440 and 390, and fails on horizontal
  overflow, a clipped tab label, a wrong `dir`, or a missing view. No Playwright dependency: it
  drives Chrome over CDP with node's built-in WebSocket.
- Two harness lessons worth keeping: a full-page `Page.captureScreenshot` resizes the viewport, so
  the viewport shot must be taken first or it looks scrolled; and `goToSection()` in `main.js`
  whitelists routes, so a new tab needs a branch there or the click lands on Home.

### Verified

`npm run build`, `npm run check:migrations` (132 files) and `npm run check:contracts` pass. The
screenshot gate passes in all four combinations: no horizontal overflow, five tabs not clipped at
390, `dir` correct per language, three cards and five totals rendered.

### Not done

- The PR is not open: pushing needs a short-lived GitHub token and the browser flow (sudo code from
  Gmail) did not fit the pass budget. Branch `feat/cross-specialty-portfolio` holds the work.
- Signed-out and second-account checks are not run on the deployed site yet; they need the merge.
  The RPC itself was already proved to raise `42501` when unauthenticated on 2026-12-08.

---

## Account file on the new-accounts board (2026-12-09, awaiting his go-ahead)

**His words.** Tapping any account in any lane opens that account's full file, the whole row as the
target. The file shows name, email, phone, university and year, the specialty, the signup date, the
account status, and the card at full size with its decision. It works from every lane and from a
direct link, and coming back keeps his place. Inside the file he can approve an account even when
there is no card or the profile is incomplete, the record saying he approved without a document,
with the missing items listed but not blocking him. Row buttons stay as they are for carded rows.

**Built (branch `fix/decision-lane`, not pushed).**
- `#/admin/cards/<profile id>` is the file's own address. `parseRoute` reads it into
  `state.cardOpen`, so a pasted link opens the file and the browser's Back returns to the board.
- The whole row is the tap target (`data-card-open`, `role="link"`, Enter and Space too). A decision
  button and a WhatsApp reminder keep their own tap; the thumbnail no longer swallows the row tap.
- `openCardFile` remembers the board's scroll and lane; `closeCardFile` writes `#/admin/cards`,
  re-renders, restores the scroll and focuses the row it left. Measured on the desk: 239 → 239 with
  the row focused.
- `cardFile()` renders the gap first (the missing items and, when there is no card, the approval
  that accepts them), then the facts, then the card at full width with اعتماد/رفض beside it on a
  desk and under it on a phone. One back link per width.
- `app_private.admin_approve_account_without_document(p_profile_id, p_reason)` in
  `supabase/migrations/20261209190000_approve_without_document.sql`: admin-guarded, only from
  `PENDING_VERIFICATION`/`REJECTED`, sets VERIFIED with `verified_by`/`verified_at`, and writes an
  audit row `TRAINEE_VERIFICATION_APPROVED_WITHOUT_DOCUMENT` with
  `{document_backed: false, missing_fields: [...]}`. A `public.` SECURITY INVOKER wrapper checks
  `APPROVE_REQUESTS`. The card review RPC is untouched, so a carded row still needs its document.

**Why a separate path.** `admin_review_trainee_verification` refuses a decision without a PENDING
document and a waiting account. That refusal is right for a document review; approving a person
without one is a different decision and gets its own audit action rather than a loosened guard.

**Not done.** The migration is written but not applied to prod, nothing is pushed, no PR, nothing
deployed: he asked to see the 390 shots first. Not yet checked: a real no-card approval end to end
against prod, and the file on a phone with a session (the demo fixtures carry it for now).

**Open question for him.** The demo fixtures are the only place the lanes can be photographed; the
live board needs his session. If he wants the file shot on real data before it ships, that needs a
screenshot taken while signed in as him.

## Two loose ends from the Dec 9 signup numbers (not chased, by instruction)

- **One account has never signed in that was not on the 54 list.** 55 accounts created before the list
  went out have still never signed in, one more than the 54 it carried. It is a December account, not
  a new signup; the list was built with its own filter and the reason was not established.
- **One profile with no matching auth user.** Three profiles were created on Dec 8 but only two auth
  users were, and the extra profile predates the first new auth user by four hours. Unknown origin.

---

## Pass 6 - 2026-12-10 - the student logbook link, and what the logbook route really is

### Shipped (PR #155)

- **The admin screen's "student logbook link" pointed at thirteen Vercel hosts that all redirect
  to the portal home**, so twelve of thirteen links landed a student on the home page instead of a
  logbook. `src/admin-workspace.js` now derives the map from the portal's own directories:
  `https://mentoro-portal.pages.dev/logbooks/<directory>/`, with the two names that differ from the
  specialty slug written out (`anaesthesia-critical-care` -> `anesthesia-icu`, `ophthalmology` ->
  `ophthalmology-student`). `ophthalmology-clinical` is retired and now gets no link rather than a
  link that redirects somewhere else. The issued panel says the student signs in for the cloud copy
  and that the bare link is a copy saved on their device.

### What the route actually is (measured, not assumed)

- `GET /logbooks/<directory>/` answers **403** to an anonymous request on all twelve real
  directories: the device gate is in front of it.
- Signed in, `/logbooks/cardiology/` serves the real Cardiology runtime and says **"Opened without
  the portal, changes are saved on this device only"**. With `?instance=...` and no ticket it says
  "Local preview". The cloud logbook only opens from the portal, because that is what mints the
  one-use launch ticket the gate trades for a device cookie. **No static link can hand a student
  their cloud logbook**; that is a property of the gate, not a bug in the link.

### Found, not fixed

- **The standing test trainee has no live logbook any more.** Its enrollment `ed41d82e-...` is
  `CANCELLED` and its account is `PENDING_VERIFICATION`, so Home correctly says "No open logbook
  yet". The logbook instance from the Dec 7 proof (`fe02c077-...`) is no longer reachable through an
  active enrollment. Every logbook-facing item on the queue (the "New session" dialog overflow, the
  new-tab affordance, a trainee walk with screenshots) is blocked until a trainee with a live
  enrollment exists again. Needs a decision: reopen the test trainee through the real admin path, or
  accept that logbook work is checked against fixtures only.
- **The license panel issues per-specialty keys for standalone logbooks that have no deployment.**
  The link now goes somewhere real; a key with nothing to unlock it is the deeper problem. Either
  tie licenses to a logbook instance or retire the panel. Product call.
- **Migrations are still applied by hand.** Two this week went in through the SQL editor. Nothing
  verifies what production has actually run, and the one time this pass relied on it, a migration
  failed on first run because a primary key made a nullable column NOT NULL.

### Proposed

- **An unassigned admission has no path to a doctor.** Acceptance now works in any specialty, and
  the enrollment records `mentor_profile_id` NULL. Nothing in the product later assigns a mentor to
  that enrollment, and only two doctors are approved. Worth deciding what turns an unassigned
  enrollment into a supervised one before the queue fills with them.

---

## Pass 7 - 2026-12-10 - the two Dec 9 loose ends, answered from production

### Answered (reads only, nothing written)

- **The never-signed-in account that was not on the 54 list is not an account.** Of 121 auth
  users, 55 have never signed in, and two of those have no email at all:
  `b1a7c0de-0001-4a11-8c1a-6d0e00000001` (Dr Ibrahim Mandour) and
  `b1a7c0de-0002-4a11-8c1a-6d0e00000002` (Dr Abdel Moneim El-Hosy). Both were created at the same
  instant (2026-12-05 10:32:51), carry no provider in `app_metadata` and no password, and hold role
  `MENTOR` with status `PENDING_VERIFICATION`: they are the placeholder rows behind the two approved
  doctors and their 500 seats each, and they can never sign in. The real pool today is 53, one below
  the 54 on the list because one of those has signed in since. So nothing is missing; the extra row
  is a placeholder.
  **Consequence:** any future "has not signed in yet" reminder list has to exclude accounts with no
  email, or it will chase those two placeholders forever.
- **The profile with no matching auth user is gone.** `public.profiles` left-joined to `auth.users`
  returns 0 orphans today, so the Dec 8 extra profile now resolves. Nothing to chase.

### Still blocked

- The logbook items (the "New session" dialog overflow, the new-tab affordance, a trainee walk with
  screenshots) still need a trainee with a live enrollment. Reopening the standing test trainee is
  authorized, but the admin sign-in on production is not established: `mustafaelwazan@std.mans.edu.eg`
  holds `SUPER_ADMIN` in `public.profile_roles`, the account is not banned and has a bcrypt password,
  yet the password stored in the vault is rejected by mentoro-portal.pages.dev ("That email or
  password is not right.") with no session created. Waiting on a confirmed password; no other way
  into admin will be tried.

---

## Pass 8 - 2026-12-13 - admin sign-in works, the queue reads applications, place demand is stored

### Shipped

- **Admin sign-in is no longer a blocker.** The vault entry "Mentoro admin production" signs in to
  mentoro-portal.pages.dev. Pass 7 recorded the stored password as rejected; it is not. Every
  admin flow is now testable on production, which unblocks the whole admin side of this backlog.
- **The admin Requests tab reads the applications** (`#165`, then hotfix `5784efe`). It read
  `trainee_specialty_access`, which the current flow only writes for an account it reaches, so a
  WAITING applicant in a specialty with no approved mentor never appeared there. It now lists live
  `intake_applications` through `admin_list_applications` and renders them with the same card, so
  Accept and Decline run the same `admin_decide_application`. Proof: 33 rows before, 57 after, with
  WAITING cards in specialties that have no approved mentor.
  The first version computed the queue before the applications loaded and painted an empty Requests
  tab; the hotfix loads them first. That is the second time this lazy-load pattern has produced a
  false empty state (the Applicants counter did the same), so anything computed above a lazy read is
  worth checking for it.
- **The applicant's governorate is now in the database** (`#166`). The public form only ever wrote it
  to Notion. `mentoro_intake_outbox.governorate_ar` is a stored generated column over the payload the
  row already carried, so the function, the Notion write and the outbox path are untouched. Proven
  with a synthetic no-mail submission and removed afterwards.
- **The specialty card says the logbook opens in a new tab** (`#167`): the external-link mark and the
  line the home card already had.

### Found, not fixed

- **Governorate coverage is thin and cannot be repaired from the database.** 46 of 71 Notion rows
  have no governorate (the Dec 5-7 submissions predate the field), and 13 governorate-bearing people
  have no database row at all: they applied through the public form, which writes the outbox and
  Notion and nothing else. Any place-level demand report has to read Notion in place for those.
- **Mentors cannot be placed by governorate.** `mentor_profiles` has no location column; the only
  hint is free-text `institution`. A "we need a doctor in X" list can say where the applicants are,
  never where the doctors are.
- **Three PENDING verification documents sit on accounts already VERIFIED**, so the review queue
  counts cards nobody needs to decide.

### Proposed

- **Show the governorate on the admin application card.** The data now exists in
  `intake_applications.preferred_places` (code form) and in the outbox column, but `admin_list_applications`
  does not return it, so the admin deciding an applicant cannot see where they want to train. It is a
  one-line addition to the RPC's jsonb plus one line on the card. Not shipped unasked: it changes what
  the admin screen shows.
- **Capture the governorate for the 46 older applications** if he wants a place-level picture of the
  whole cohort; the only route is asking those applicants, since the data was never collected.

---

## Pass 9 - 2026-12-14 - the accepted applicant keeps the doctor the queue resolved

### Shipped

- **Accept now assigns the mentor** (`#170`, merged as `526e0c0`, applied to `mentoro-prod` the same
  day). `admin_decide_application` resolved the next approved doctor and then dropped it: the
  enrollment it created was `DIRECT`, and the enrollment constraint required a `DIRECT` row to have
  no mentor, so every trainee admitted through the queue started unassigned. Two changes: a `DIRECT`
  enrollment may carry the mentor the accept resolved, and the accept stamps it on the enrollment it
  just created. Nothing else about the enrollment moved - still no offering, slot or end date, still
  one logbook instance.
  Proven on production with a synthetic orthopedics applicant accepted from the Requests screen:
  enrollment `10c6d66a-...` came back `DIRECT` / `ACTIVE` / mentor `b1a7c0de-...` (the doctor
  `intake_next_mentor` returns); the same path before the fix produced a null mentor. Test rows
  removed, counts back to 78 applications / 19 enrollments / 19 instances.
- **A contract test now guards it** (`scripts/check-intake-accept-mentor.mjs`, wired into
  `npm run check:contracts`). It reads the last migration that defines `admin_decide_application`
  and the last definition of the enrollment constraint, and fails if the accept stops stamping the
  mentor or if the constraint goes back to forbidding one on a `DIRECT` row. The bug was silent for
  exactly one reason: nothing checked that the two halves agreed.

### Found, not fixed

- **The first two attempts at this fix failed for two different reasons, both worth remembering.**
  The private helper `app_private.admin_decide_specialty_access` takes `(access_id, decision, note
  text, request_id uuid)` - the third parameter is a note, not a mentor, so passing a uuid there
  raises a runtime type error. And the RPC aborts as a whole on any error, so the admin sees the
  generic "تعذّر تنفيذ الإجراء. لم يتغيّر شيء" with no cause. Reproducing the failing statement
  directly in SQL is what surfaced the real constraint.
- **Three `PENDING` verification documents still sit on accounts that are already `VERIFIED`.** The
  admin board already hides those accounts (`waitingCards()` filters on account status), so the
  count is honest, but the rows stay in the table and would show up in any raw queue query.

### Proposed

- Nothing new. The open proposals from Pass 8 stand: the governorate on the admin card is now
  shipped (`#168`, `#169`), and capturing the governorate for the 46 older applications still needs
  the applicants themselves.

---

## Pass 10 - 2026-12-17 - the pipeline gets a gate, and the dialog overflow gets a cause

### Shipped

- **The orchestrator's review stage enforces the schema gate unasked** (`#174`, `42b6c5e`). Every
  pass now runs `check:migrations`, the new `scripts/check-migration-schema-refs.mjs` and
  `check:contracts` whatever the caller asked for, and a failure fails the pass. The schema check
  reads the schema the migrations define, in order, and refuses an INSERT or UPDATE naming a table
  or column no migration has created at that point; a throwaway migration with an invented column
  fails it and names the column.
- **The New entry dialog stopped scrolling sideways** (`#175`, `8f4cb9e`). The cause was not the
  field grid: the hidden upload input (`mp-file`) is absolutely positioned at 1px by `flow.css`, but
  the dialog rule `.dialog-fields input{width:100%}` outranks it, so the invisible input stretched
  to the dialog's full width and pushed 38px past the edge. Reproduced on the live portal as the
  trainee (clientWidth 718, scrollWidth 757), fixed by excluding `mp-file` from that rule in every
  specialty and its standalone copy, and measured after at 718 with no page overflow. At 390 the
  dialog is full width with single-column fields.
- **Second real task through the pipeline**, artifact
  `.agents/orchestrator/runs/2026-12-16T09-14-10-846Z`. It planned, implemented, reviewed and
  verified in 45 seconds; its patch aimed at the grids and did not fix the overflow, and the live
  measurement caught that. The pipeline produces work fast; the verification that counts is still a
  person or an agent measuring the real screen.

### Found, not fixed

- **The branch preview alias is not usable for verification.** `fix-new-entry-dialog-overflow.
  mentoro-portal.pages.dev` and the short-hash form both return "Deployment Not Found", so a branch
  cannot be checked on a live URL. That is why the fix was proved by measuring production after the
  merge instead of before it, which is the wrong order.
- **Three `PENDING` verification documents still sit on accounts already `VERIFIED`** (carried from
  Pass 8). The admin board hides those accounts, so the count he reads is honest; the rows linger.

### Proposed

- **The logbook redesign brief** is written and waiting on Muse: `docs/design/
  LOGBOOK_REDESIGN_01_CARDIOLOGY.md`. Its first open decision is whether the logbook becomes
  Arabic-first, which decides whether this is a real redesign or a repaint.

### Blocked

- The doctor-places migration waits on his OK (main is taking it to him with the preview screens).
- The rate-limit edge function deploy needs a Supabase token or a dashboard paste; until then the
  limiter is inert, and it fails open by design.

### Pass 12 (Dec 17)

- Shipped: the Arabic chrome that his rule covers ("Cardiology logbook" under the logo, the MENTORO
  model line, Emergency), Emergency moved into Today, the 390 figure fold fixed (the flow layer pins
  that grid to two columns with `!important`; the redesign layer overrides it at equal weight plus a
  longer selector), and pink reduced to one meaning (the active nav item).
- Shipped: the dashboard hero card removed on his instruction, Recent activity moved beside Next
  focus so the page opens on the trainee's records. Guarded the `quickAddHero` binding.
- Verification note: `mentoro-portal.pages.dev` answers curl with a Cloudflare 403, so command-line
  polls read an error body and look like a stale deploy. Verify that site in a browser only.
- Not rolled out: the redesign layer stays on cardiology until he has reviewed it.

---

## Pass 13 - 2026-12-20 - the gate learns what the trainee already sent

### Shipped

- **The pending-account gate told every trainee to upload a card, including the ones who had
  already sent it.** The copy was one fixed sentence, so a trainee whose card was in review read
  "upload your card below" directly above the list showing that same card as `Under review`, and
  sent it again. The body now follows the newest document on file: nothing sent (the original
  ask), sent and waiting ("your card reached us on <date>", with the date from the document's
  `created_at`), or rejected ("your card needs a clearer photo"). 7 of the 33 pending accounts are
  in the sent-and-waiting state today.
- **The demo could not show that state, which is why the copy went unnoticed.** `?account=` always
  built an account with no documents. `?card=pending` and `?card=rejected` now put a card on the
  pending account, so the screen can be reviewed in the state most pending signups are in.
- **The card's "Remove" button was the widest thing on the card at 390.** Below 420px the document
  row put it on its own full-width line, above the upload button, so a destructive action looked
  like the main one. It now sits end-aligned under the state chip at 36px tall: measured at 390,
  the row is 276x72 with a 56x36 button, where it was 276x76 with a 276px-wide one. At 1440 the row
  is unchanged (458x40, 62x40 button).

### Found, not fixed

- **33 accounts are pending, the oldest since 2026-11-04.** The gate says what is being checked but
  not how long it has been waiting or who to ask. Worth a decision: show the wait since the
  document date, or leave the queue silent.

### Notes

- The `[data-id-card]` handler removed in `#191` was dead: nothing in the repo rendered the
  attribute or the `#id-card-<id>` panel it toggled.

---

## Pass 14 - 2026-12-21 - the card queue serves the person who has waited longest

### Shipped

- **The cards lane was ordered newest-first.** The query behind it asked for the newest pending
  document first, so the lane worked top-down through the freshest uploads and the oldest card sank
  to the bottom for good. Seven cards are waiting today: four uploaded on 5 Dec, two on 6 Dec, one
  on 9 Dec. The four oldest were last in the lane and had waited 16 days. Now oldest first.
- **The row says how long it has waited.** The meta line leads with the wait ("مستنية من 16 يوم",
  "Waiting 16 days"), because the lane is sorted by it and the meta line truncates on a phone: a
  date at the end of it was the first thing to disappear at 390. Latin digits, like every other
  count on the board.
- **The demo fixture carries upload dates**, so the order and the wait can be reviewed without a
  database.

### Checked

- 390 and 1440, Arabic and English: no horizontal overflow, the lane reads oldest-first, and the
  wait is visible at 390 before the truncation point.

### Found, not fixed

- **Seven cards wait, the oldest since 5 Dec.** The lane is now fair; the queue is still his to
  clear, and the reminder button only exists in the no-card lane. A reminder for a card that is
  waiting on a decision would be a message to the trainee, not to him, so it was left alone.

---

## Pass 15 - 2026-12-23 - the portfolio prints as a sheet, and the signup guard is confirmed live

### Shipped

- **The Portfolio printed as a narrow strip with clipped cards.** On paper the view kept its
  two-column grid, so at a print width each card was about 150 px wide and its meta lines
  ("خريطة المنهج: 9 من 34", "آخر نشاط") ran past the card edge, while half the A4 sheet stayed
  empty. The print stylesheet now sets `@page { size: A4 portrait; margin: 12mm }`, drops the grid
  to one card per row, keeps each card unbroken across pages, and fixes the card headings at 12pt.
  Rendered both languages through `Page.printToPDF` and read the pages: three cards, no clipping,
  no horizontal run-off, the tab bar and the print button gone.
- **The portfolio's own screenshot gate was re-run** (`scripts/screenshot-portfolio.mjs`): Arabic
  and English at 1440 and 390, `dir` correct in both, five tabs not clipped, no page overflow.

### Checked

- **Finding 9 is answered: the signup email guard is live in production.** `mentoro-prod` has both
  `public.email_address_problem` and `public.guard_signup_email_address` (SECURITY DEFINER), and
  the trigger `guard_signup_email_address` is present on `auth.users`. A direct `/auth/v1/signup`
  with the public key therefore cannot create an account on a misspelled provider domain.
- **The outbox is clean**: 48 rows synced, none pending, none stuck. The four submissions since
  yesterday all synced, so the option-set repair from the previous pass holds. The row that was
  stuck on 21 Dec is in Notion.

### Found, not fixed

- **The printed page still lays the app out at about 426 px of a 794 px sheet**, so the A4 sheet is
  half empty even with one card per row. The `@page` rule does not widen the app container, and the
  cause was not found inside this pass's budget. Next pass: measure the print viewport width first,
  then decide between widening the shell in print or accepting a narrower, denser sheet.
- **The totals strip puts five figures in a three-column grid**, so the fifth ("طوارئ") sits alone on
  a second row with two empty cells under it. It reads fine on screen; on paper it looks unfinished.

---

## Pass 16 - 2026-12-24 - the printed portfolio fills the sheet

### Shipped

- **The A4 sheet came out half empty, and the cause is now known.** The portal shell is
  `width: min(430px, 100%)` below the 901px desktop breakpoint, and a printed page is narrower than
  that breakpoint, so print inherited the phone column and the Portfolio printed as a 426px strip
  inside a 794px sheet. The print stylesheet now sets `.shell { width: 100%; max-width: none }` and
  lets the cards flow with `repeat(auto-fit, minmax(300px, 1fr))`: two columns at A4 portrait, one
  on anything narrower.
- **Proof**: both languages rendered through `Page.printToPDF` with `preferCSSPageSize`, pages read
  back as images. Arabic: totals strip on one row, two cards side by side, third card alone, no
  clipping, tab bar and print button gone. English: same, `dir` correct.

### Corrected

- Pass 15 recorded the narrow printed column as "found, not fixed, cause not found". The cause was
  the shell's phone width, not the print rules, and it is fixed above.

### Checked

- `check:migrations`, `check:contracts`, `build` green.
- Intake outbox clean: 50 synced, none pending, none stuck; two applications arrived since the last
  pass and both synced.

---

## Pass 17 - 2026-12-25 - the portfolio's owner-only access becomes an enforced contract

### Shipped

- **`scripts/check-portfolio-access.mjs`**, wired into `check:contracts`. It reads the migrations in
  order and fails if `public.get_my_portfolio()` ever stops being owner-only: PUBLIC or anon holding
  EXECUTE, a missing `security definer`, a missing `set search_path = ''`, a caller-supplied
  argument, or a body that stops referencing `auth.uid()`. Proved it can fail: a throwaway
  migration granting `to anon` fails it with "anon can execute get_my_portfolio()", and the same
  migration removed passes it again.

### Checked - the access proof the portfolio brief asks for

- **Signed out, from production**: `public.get_my_portfolio` is `SECURITY DEFINER` with
  `proconfig = search_path=""`, `has_function_privilege('anon', …)` is **false** and
  `has_function_privilege('authenticated', …)` is **true**. An unauthenticated caller cannot execute
  it, so a signed-out browser has no path to any trainee's portfolio.
- **Second account**: the function takes no arguments, and its body resolves the owner from
  `auth.uid()`. There is no parameter through which one account can name another, so a second
  account can only ever read its own rows. This is proven from the function definition rather than
  by signing in as a second trainee; the check above keeps it that way.
- No shareable token or link exists for the portfolio: the view is a signed-in route, the RPC is
  authenticated-only, and the print path produces a local PDF.

### Checked

- `check:migrations`, `check:contracts`, `build` green.
- Intake outbox clean: 51 synced, none pending, none stuck; one application since the last pass,
  synced.

---

## Pass 18 - 2026-12-26 - the Portfolio tab may lead nowhere for a pending account (unconfirmed)

### Found, not fixed - needs a signed-in retest first

- **On a live signed-in session (a pending account, incomplete profile), tapping the Portfolio tab
  changed the URL to `#/portfolio` but the Home screen stayed rendered**, and navigating straight to
  `#/portfolio` in the same session did the same. The tab is offered to every non-admin account, so
  if this reproduces, a brand-new trainee has a tab that silently does nothing.
- **Not reproduced.** The session on that browser profile ended before a second attempt (the portal
  came back on the signed-out landing page), so there is no cause yet and nothing was changed.
  Next pass, with a fresh sign-in: open `#/portfolio` as a pending account and as the approved test
  trainee, capture console errors, and only then decide. Do not "fix" this blind.

### Checked

- **`public.get_my_portfolio` is present and correct in production**: `SECURITY DEFINER`,
  `proconfig = search_path=""`, `anon` cannot execute it, `authenticated` can. So a dead Portfolio
  tab is not a missing RPC.
- `check:migrations`, `check:contracts`, `build` green.
- Intake outbox clean: 51 synced, none pending, none stuck; no new application since 24 Dec.

### Note

- The Supabase dashboard session on the `config-b` browser profile has signed out; the SQL work this
  pass ran on `config-h`. Worth knowing before planning a pass that expects the dashboard.

---

## Pass 19 - 2026-12-27 - the Portfolio's roadmap line reads ٠ من ٠, and the retest that came before it

### Found, not fixed in production - a migration is written and waiting for his OK

- **The Portfolio's roadmap line is always zero.** Signed in as the test trainee at 390 in Arabic,
  the Cardiology card read "خريطة المنهج: ٠ من ٠" while Home and the logbook read "٧ من ١١٧ بندًا"
  from the same state. `get_my_portfolio()` counts an item as done only when the stored value is the
  JSON boolean `true`; the logbook writes the string `"done"`, which is what
  `app_private.get_my_logbook_summary` has always counted. So `roadmap_done` is 0 for every trainee.
- **`20261227090000_portfolio_roadmap_done_counts_done.sql` is written and in the repo, not applied.**
  It replaces the function with the same shape and access rules and counts both spellings. It touches
  no table, column, grant or policy. It needs his OK before it goes to `mentoro-prod`, because a
  function replacement on his database is his call.
- **Second half, for the same follow-up:** `roadmap_total` is the size of the trainee's own roadmap
  map, not the curriculum, so it reads 0 until an item is logged and would read the wrong number even
  then. The portal already has the curriculum total from `src/logbook-catalogue.json` (117 for
  Cardiology), so the client should show that total beside the RPC's done count. Not shipped yet: on
  today's RPC it would print "٠ من ١١٧" next to Home's "٧ من ١١٧", which is worse than hiding the
  line. It goes in with the migration.

### Checked - the dead Portfolio tab did not reproduce

- Signed in as the approved test trainee, tapping the Portfolio tab rendered the view correctly:
  `#/portfolio`, heading "ملفي التدريبي", totals strip (1 specialty, 3 sessions, 2 cases, 2
  procedures, 0 emergency), one Cardiology card, no console errors, no unhandled rejections. The
  Pass 18 observation was on a pending account with an incomplete profile, which this pass could not
  recreate without creating a real signup; that case stays open and needs a pending account to test.
- `check:migrations`, `check:contracts`, `build` green.

---

## Pass 20 - 2026-12-28 - the Portfolio's roadmap line now reads what Home reads

### Shipped

- **The Portfolio card's roadmap progress comes from the same two sources Home uses.** The RPC counts
  roadmap items inside the trainee's own map, so a trainee who has done the work still read
  "خريطة المنهج: ٠ من ٠" while Home read "٧ من ١١٧ بندًا". When a row arrives without a roadmap total,
  the view now asks `get_my_logbook_summary` for the done count and `curriculum-totals.json` for the
  curriculum total, exactly as Home does, and leaves any row that already carries a total untouched.
  If either read fails the line is simply not shown, as before: no invented number.
- This does not need the Pass 19 migration. That migration is still worth applying, because it makes
  the done count right inside the RPC for every caller.

### Corrected after the deploy - the change did not fire, and the numbers still disagree

- **The enrichment never ran for the test trainee**, because its guard only fires when a row arrives
  without a roadmap total, and this row arrives with one. Live, the Cardiology card still reads
  "خريطة المنهج: ٠ من ١٠" while Home reads "٧ من ١١٧ بندًا". So the claim above that "the Portfolio
  now reads what Home reads" is wrong, and nothing about the number changed on screen.
- **The three sources do not reconcile, and that is the real work.** This trainee's
  `logbook_html_states.state->'roadmap'` for instance fe02c077 is an **empty object**: 0 keys, 0
  "done", 0 true. The RPC's total of 10 therefore cannot come from that map, Home's 117 is the
  catalogue total, and its 7 is drawn from something else again. Next pass: find where Home's done
  count actually comes from, then make the RPC and the card read that one source. Do not touch the
  line again until the source is known.

### Checked

- `check:migrations`, `check:contracts`, `build` green.

---

## Pass 21 - 2026-12-29 - the roadmap line now reads the logbook Home reads

### Shipped

- **The Portfolio's roadmap line is computed the way Home computes it, for the same logbooks.**
  Yesterday's attempt was guarded on a row arriving without a total, so it never ran. It now always
  reads `get_my_logbook_summary` (the done count, which counts the `"done"` values the logbook writes)
  and `curriculum-totals.json` (117 for Cardiology) for every open logbook, and a row whose specialty
  has no open logbook shows no line at all.
- **Why the old numbers could not be right:** the RPC's `roadmap_total` is the size of the trainee's
  own roadmap map, and its `roadmap_done` counts the boolean `true`. The test trainee's ACTIVE
  Cardiology instance has 10 keys and 0 booleans, so the card read "0 of 10" while Home read
  "7 of 117" from the same enrollment.

### Checked - the data, before changing anything

- The test trainee has **two Cardiology enrollments**: one ACTIVE (instance 350b9615, roadmap 10
  keys) and one CANCELLED (instance fe02c077, roadmap 0 keys). That is why the instance the brief
  names, fe02c077, showed an empty map: it belongs to the cancelled enrollment. The ACTIVE one is the
  logbook Home reads.
- `check:migrations`, `check:contracts`, `build` green.
- Intake outbox clean: 51 synced, none pending, none stuck.

### Still open

- The Pass 19 migration (`20261227090000`) is still unapplied and still worth applying: it fixes the
  RPC's done count for every caller, not just this screen.

---

## Pass 22 - 2026-12-30 - one specialty on a desktop no longer sits in a corner

### Shipped

- **The Portfolio's card grid used `auto-fill`**, so at 1440 with one specialty the browser kept four
  250px tracks and the single card sat at the right edge with three empty columns beside it, while
  the totals strip above it spanned the full width. `auto-fit` collapses the empty tracks: one card
  fills the row, two split it, three share it. The 390 layout is unchanged, one column either way.

### Checked

- Signed in as the test trainee at 1440 in Arabic: the Portfolio renders with the desktop sidebar, no
  horizontal overflow (scrollWidth = clientWidth = 1440), the roadmap line reads 7 of 117, and the
  card is the defect above.

---

## Pass 23 - 2026-12-31 - the Portfolio's access proof, checked end to end

### Checked - the brief's access requirement, all four ways

- **Anonymous, at the database**: `public.get_my_portfolio()` is SECURITY DEFINER with `search_path=""`,
  `has_function_privilege('anon', …)` is false and `('authenticated', …)` is true. Nothing anon can
  call returns portfolio data.
- **Signed out, in the browser**: a session with no login opening `#/portfolio` renders the sign-up
  landing page, with no portfolio markup, no cards and no data.
- **A second account**: the function takes no arguments and resolves the owner from `auth.uid()`, so
  one account cannot name another. Enforced statically by `scripts/check-portfolio-access.mjs`.
- **An admin**: an admin session opening `#/portfolio` gets the admin workspace, not a trainee
  portfolio; admins reach trainee data only through the existing admin gates.
- No token, no shareable link and no generated file exist for this view: it is a signed-in route over
  an authenticated-only RPC, and printing produces a local PDF.

### Checked - the view itself, both languages

- 390 Arabic and 390 English as the test trainee: heading, totals strip, one Cardiology card with
  "Curriculum: 7 of 117", last activity, the owner note and the print button. Direction correct in
  both, no horizontal overflow, tab bar intact.
- `check:migrations`, `check:contracts`, `build` green.
- Intake outbox clean: 52 synced, none pending, none stuck; one application since the last pass and
  it synced.

### Left for the next pass

- The remaining scope items on the portfolio RPC (sign-offs, and discussions in the totals) need a
  migration, so they wait with `20261227090000` for his OK on applying schema to production.

---

## Pass 24 - 2027-01-01 - the specialties list stopped counting a cancelled logbook as open

### Shipped

- **The Specialties tab said "مفتوحة · تدريبان" for a specialty with one open logbook and one
  cancelled one.** The count behind that line counted every enrollment for the specialty, whatever
  its status, so a cancelled enrollment read as an open training. It now counts only `CONFIRMED` and
  `ACTIVE`, the same set the rest of the portal treats as open. With the test trainee the line goes
  from "2 trainings" to "1 training", which is what she actually has open.

### Checked - the 390 Arabic walk this pass

- Portfolio (Arabic and English), the logbook hub, the Specialties list and Account, all at 390 as
  the test trainee: direction correct, no horizontal overflow on any of them, tab bar intact.
- The logbook hub reads "آخر تحديث من ٢٢ يوم" and the counts use the Arabic dual forms correctly
  ("تسجيلان", "٣ تسجيلات"); checked the strings before calling anything a defect, and the colloquial
  "من ٢٢ يوم" is consistent with the rest of the portal's Egyptian copy.
- Intake outbox clean: 53 synced, none pending, none stuck.
- `check:migrations`, `check:contracts`, `build` green.

### Left for the next pass

- The UI half of sign-offs and discussions, which cannot be built or verified until
  `20261231090000` is applied: shipping it blind would add a code path nobody can see working.

---

## Pass 25 - 2027-01-02 - applications closed on the public form, with the apology in its place

### Shipped

- **The public application page (`apply.html`) no longer takes applications.** Its door, the specialty
  picker and the "create your account and continue" button are replaced by one card: an eyebrow, a
  heading, the apology Mustafa wrote (in the professional wording he approved) and a quiet line for
  people who already have an account. Both languages, one switch: `APPLICATIONS_CLOSED` in
  `src/apply/main.js`; flip it to false and the door comes back exactly as it was.
- **The intake endpoint refuses new submissions server-side**, in `supabase/functions/mentoro-intake`:
  a POST that is not the admin backfill gets 503 `applications_closed` with both messages. Hiding the
  form is not closing the door. The backfill action still runs, because it only drains rows accepted
  before the close.
- Untouched, by his instruction: existing applications, the waiting list and the queue; signup; and
  the in-portal "اطلب الوصول" for accounts that already exist.

---

## Applied to mentoro-prod - 2027-01-02 - the portfolio's roadmap counter

### Shipped

- **`20261227090000_portfolio_roadmap_done_counts_done.sql` is applied to production.** The old
  function definition was captured first, then `get_my_portfolio()` was replaced. On the test trainee
  (Cardiology) `roadmap_done` went from 0 to 7 against the same `roadmap_total` of 10, with the row
  count and the session/case/procedure totals unchanged.
- **The file in the repo now carries exactly what runs in production.** The earlier draft also dropped
  the `ACTIVE, CONFIRMED` filter and the per-specialty grouping, so a cancelled enrollment would have
  come back as a second card for the same specialty (the test trainee has exactly that pair) and a
  cancelled training would have shown up in the Portfolio again. Only the done test changed: an item
  counts when it is stored as `"done"` or as a boolean `true`.
