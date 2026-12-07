---
name: mentoro-ui-rules
description: UI rules for the MENTORO platform (src/*.js, src/style.css, public/logbooks). Use for any visual or layout change, new screens, forms, tables, dialogs, Arabic or right-to-left work, or before merging UI. Includes the screenshot gate at 390 and 1440.
---

# MENTORO UI rules

Read the real code before designing. Reuse what exists, add little.

## What the app uses today (checked against the code 2026-12-07)

Two surfaces share the brand, and they are not the same stylesheet.

- **The portal** (`index.html` -> `src/portal/main.js`, `src/portal/portal.css`) is what a trainee and an admin meet at mentoro-portal.pages.dev. It is **Arabic first**: `index.html` is `lang="ar" dir="rtl"`, every string goes through `t()` with an `ar` and an `en` table (both hold the same keys), and the top-bar button switches language, `dir` and `document.title` through `applyLang()`. English is the second language, not the default.
- **The old workspace app** (`workspace.html` -> `src/main.js`, `src/style.css`, `src/admin-layout.js`) is still served at `/workspace`. It is English only, `lang="en"`, no `dir`, and it is where the `.button`, `.status-chip`, `.empty-state`, `.field`, `.loading-panel` and `.admin-*` classes come from.

Portal tokens (`src/portal/portal.css` `:root`): `--ink #101E36`, `--ink-soft #24334E`, `--paper #FAFAF8`, `--surface #fff`, `--red #A92332` (brand), `--action #1B2430` (primary button), `--muted #5B6472`, `--line #E6E3DC`, `--ok #2E6B4F`, `--error #B14A5E`. Type ramp `--fs-1`..`--fs-7`, with a taller step for Arabic under `:root[lang="ar"]`.
Fonts come from Google Fonts in `index.html`: `Noto Sans Arabic` for display, `IBM Plex Sans` then `Noto Sans Arabic` for body. That is a network dependency, so a system Arabic stack must still read well when the fonts fail.
Focus ring: `:focus-visible { outline: 3px solid rgba(169,35,50,.35); outline-offset: 2px }`. The old app uses its own; new controls use the ring of the surface they live in.
Portal parts to reuse before writing new CSS: `.btn` with `--primary`, `--ghost`, `--quiet`, `--danger`, `--google`, `--small`, `--block`, `--blocked`; `.chip` with `--ok`, `--soft`, `--red`, `--wait`; `.card`, `.card--lead`; `.list-row`; `.field`; `.check`; `.progress`; `.toast-slot` with `notice()`; `emptyState()` in `main.js`.

## Rules

1. **Arabic and right-to-left.** Any new text container that can show Arabic or user-entered names gets `unicode-bidi: plaintext` (the license card does this) and must not rely on `text-align: left`. Prefer logical properties (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align: start`) in new CSS. Test with `dir="rtl"` on `<html>` before claiming RTL support. Arabic needs a taller line height (about 1.7 for body text) and no letter spacing. Use one numeral style per screen. The app shows Western digits today; do not switch part of a screen to Arabic-Indic digits. Use a system Arabic-capable font stack, not a font that falls back to boxes.
2. **Touch targets** are at least 44 by 44 CSS px, with space between neighbours. Icon-only buttons need an accessible name.
3. **Mobile first check at 390 px wide.** Nothing scrolls sideways (`scrollWidth <= clientWidth`), nothing is clipped at the right edge, tables become labelled rows (see `.admin-table` at 640 px).
4. **Contrast** is at least 4.5:1 for body text and 3:1 for large text and UI borders. `--muted` on white passes for body text; do not use it on tinted backgrounds without measuring. Check dark mode in logbooks (`html.dark`).
5. **Reading width**: body paragraphs 65 to 75 characters (`max-width: 70ch`). Long forms use one column on small screens.
6. **Every state exists**: default, hover, focus-visible, active, disabled, loading, empty, error, success. Errors say what happened and what to do. Never leave a button that does nothing when it fails.
7. **No gradient text.** No grids of identical same-size cards when the items differ in importance. No decorative effects that move on their own. Respect `prefers-reduced-motion`.
8. **Destructive actions** use a dialog that states the consequence, asks for a reason, and for permanent deletion requires typing the exact identifier (`adminDialog` with `typedConfirm`). Never a one-click delete.
9. **Patient safety copy.** Keep the "do not enter patient-identifying information" notices in the logbooks. Never add example data that looks like a real patient.

## Screenshot gate before merge

For any UI change, take screenshots at 390 px and 1440 px of each changed view and look at them. For the admin pages run `node scripts/screenshot-admin.mjs /tmp/admin-shots --check` (needs `MENTORO_CHROMIUM_NO_SANDBOX=1` in the sandbox). It renders the real admin code against fixtures and fails on clipped tabs, horizontal overflow and missing controls. Say in the PR whether screenshots come from fixtures or the live site.

## Attribution

The idea of a "craft floor" checklist comes from pbakaus/impeccable (Apache-2.0, commit 89dd7ea). The rules above are written in our own words for this app.
