---
name: mentoro-ui-rules
description: UI rules for the MENTORO platform (src/*.js, src/style.css, public/logbooks). Use for any visual or layout change, new screens, forms, tables, dialogs, Arabic or right-to-left work, or before merging UI. Includes the screenshot gate at 390 and 1440.
---

# MENTORO UI rules

Read the real code before designing. Reuse what exists, add little.

## What the app uses today (read from `src/style.css`, `index.html`)

- Colour tokens on `:root`: `--navy #17243b` (text), `--muted #68758a`, `--red #db3650` (brand and primary action), `--border #e3e8f0`, `--surface #fff`. Page background `#f7f8fb`.
- Font: `Inter` then the system sans stack. No web font file is loaded, so do not assume Inter is present.
- Focus ring: `outline: 3px solid rgba(219,54,80,.25); outline-offset: 2px` on buttons, links, inputs and selects. New controls must use it or an equal one.
- Existing parts to reuse before writing new CSS: `.button` with `--primary`, `--secondary`, `--quiet`, `--small`, `--danger`; `.status-chip` with `--good` and `--neutral`; `.empty-state`; `.field`; `.loading-panel`; the `.admin-*` layout, table and dialog classes (`src/admin-layout.js`, `src/admin-dialog.js`).
- `index.html` has `lang="en"` and no `dir`. The app is English only today. Arabic names appear in data (`name_ar`) and in some user text.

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
