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
6. Fix what is safe and clearly right. Propose anything that changes how the product looks or
   behaves without being asked. Never merge on a red CI check.
7. Record the pass here.

Hard limits carried by every pass: no paid plans, no new Vercel deploys or Vercel project
changes, no deleting projects or repositories, never touch `mentoro-ophthalmology.vercel.app`
(Mustafa's private copy), no email or message to anyone outside the team, never put medical
content on a free model.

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

### Proposed (needs Mustafa's decision)

- **A test trainee account on production** for exercising the request -> approval -> logbook flow
  end to end. Nothing in the pass can currently open a logbook as a trainee: the gate needs a
  launch ticket from the portal, and the portal needs an approved specialty. Either a standing
  test account he approves, or admin access for the pass, would let every future pass verify the
  core product instead of only its gates.
- **Muse AI as a second reviewer.** His Muse account has the repo checked out. Login is by email
  code, so a pass that needs it loses time; ask him whether a long-lived session or a saved
  browser profile there is acceptable.
