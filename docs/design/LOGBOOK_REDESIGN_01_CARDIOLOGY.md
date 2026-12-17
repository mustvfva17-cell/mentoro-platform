# Logbook redesign, 01: Cardiology

First of the UI/UX sweep he asked for on 2026-11-29 and repeated since: take one specialty
logbook and bring it to the portal's design language properly, not a small pass. Cardiology is the
one to do first because it is the logbook the test trainee holds and the one with the most state
(sessions, cases, procedures, roadmap, rotation summary).

This document is the brief Muse reviews before anything is shown to him. Nothing here is shipped
yet.

## What the logbook is today, measured from the code

- Its own palette, unrelated to the portal: `--bg #f4f6f8`, `--surface #fff`, `--red #c91f33`,
  `--red-dark #a91527`, `--radius 16px`, and a second dark theme under `html.dark`.
- Type: `Inter, ui-sans-serif, system-ui` at 13px body, 34px h1, 10px uppercase eyebrows.
- Layout: a 246px fixed left sidebar with nine nav items, a 76px top bar, a 1600px max content
  width, a four-up stat strip, then panels of two-column record lists.
- Language: English and left-to-right, everywhere. "New session", "Clinical roadmap", "Rotation
  summary". The portal around it is Arabic first, `dir="rtl"`, Noto Sans Arabic.
- States: hover and focus exist; loading, empty and error exist per view but are drawn differently
  from the portal's `emptyState()` and `notice()`.
- Print: a `@media print` block that drops the chrome and prints the records.

## The gap that matters most

The portal and the logbook do not look like the same product, and the break is not only colour: it
is **language and direction**. A trainee crosses from an Arabic RTL portal into an English LTR
logbook in one click, and the logbook is where they spend their real time.

## Five moves

1. **One palette, the portal's.** `--ink #101E36`, `--paper #FAFAF8`, `--surface #fff`,
   `--red #A92332`, `--action #1B2430`, `--muted #5B6472`, `--line #E6E3DC`, `--ok #2E6B4F`,
   `--error #B14A5E`. The logbook keeps its dark theme, re-derived from the same tokens rather than
   from its own set. `--radius` drops from 16 to the portal's card radius so a card reads the same
   in both surfaces.
2. **One type ramp, one Arabic stack.** Noto Sans Arabic for display and body, IBM Plex Sans for
   Latin text, the portal's `--fs-1..--fs-7` steps, Arabic line height 1.7, no letter spacing in
   Arabic. The 10px uppercase eyebrow is an English-only device; Arabic gets a 12px medium label
   instead.
3. **Direction.** The logbook chrome becomes `dir="rtl"` Arabic-first with an English toggle that
   flips `dir` and copy exactly as the portal's top bar does, reusing the portal's `t()` pattern
   with an `ar` and an `en` table. Clinical record content the trainee typed stays as they typed
   it, with `unicode-bidi: plaintext` on those containers.
4. **Hierarchy and density.** The four-up stat strip becomes one lead metric (roadmap coverage)
   plus three secondary figures, so the screen says what to do next instead of presenting four
   equal numbers. The sidebar's nine items collapse into three groups (Today, Records, Review).
   Record rows gain a stable rhythm: title, meta line, action, with the row height set by the
   touch target rather than by the text.
5. **States, drawn once.** Loading, empty and error use the portal's `emptyState()` and `notice()`
   shapes, including the honest empty copy the portfolio view already uses ("nothing saved in this
   specialty yet"), and every action that can fail says what happened.

## 390

- Sidebar becomes a bottom tab bar with three groups plus a "more" sheet; nothing scrolls sideways
  (`scrollWidth <= clientWidth`).
- Stat strip becomes a two-up grid, then the lead metric full width.
- Tables become labelled rows, the same rule the portal's `.admin-table` follows at 640px.
- The entry dialog is already single column at 390 and full width; it keeps that, and gains the
  portal's focus ring and 44px targets.
- Print keeps working: the print block drops the tab bar, not the content.

## What does not change

- The patient-identifying-information notices stay, in both languages, in the same places.
- Sync semantics, the local-first store, the cloud instance binding and the offline behaviour.
- The license gate and the standalone build.

## Open decisions for Muse and him

1. **Does the logbook become Arabic-first?** This is the one that decides the size of the job. If
   yes, every string in nine views is translated and the RTL layout is rebuilt. If no, the logbook
   keeps English and we align palette, type and states only, which is a much smaller and less
   convincing result.
2. **The nav model.** Three groups and a bottom bar is my proposal; a single scrolling workspace is
   the alternative.
3. **Density.** The current screens are comfortable but long. A tighter row height shows more of the
   record without a click, at the cost of air. He is the one who reads this daily.

## Dec 17: the hero card came out

He was shown the redesign with the hero card in it and told it was coming out unless he objected.
It is out. The dashboard now opens on the trainee's own records: the figures, then Recent activity
beside Next focus, with the top bar carrying the single "Log activity" action. One revert away:
restore the removed `article.panel.hero-panel` block in `index.html` and the `quickAddHero` binding
in `app.js` comes back with it (the binding is guarded now, so its absence is not an error).
The layer has not been rolled to the other logbooks; cardiology is the one he reviews first.
