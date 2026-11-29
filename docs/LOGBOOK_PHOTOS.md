# Logbook photo attachments

Source: `shared/logbook-flow/flow.js` (Photos block) and `flow.css`. Copies reach every logbook through `scripts/sync-logbook-flow.mjs`.
Test: `scripts/test-logbook-photos.mjs` (CI step, all licensed logbooks at 390px).

Sensitive specialties: a logbook whose `<body>` carries `data-photo-sensitivity="intimate"` (Obstetrics & Gynecology) gets a stricter warning and consent tick-box.

## What the trainee sees
- Entry forms (session, case, procedure, discussion, emergency) have an optional Photos box: up to 6 photos, camera or gallery.
- Before the first photo of each form a warning must be ticked: no names, ID or file numbers, phone numbers, faces, wristbands or hospital labels.
- A cover editor opens for every photo. The trainee drags black boxes over anything that identifies a patient before the photo is added.
- More menu (mobile) or the Photos button (desktop) opens the gallery: view, delete, back up, restore.

## Storage model (device only)
- Photos live in this browser's IndexedDB (`mentoro_photos:<path>:<instance>`). They are never sent to MENTORO, Supabase, mentors or any server.
- The entry stores only the photo ids in `photoIds` (a comma separated string). That string is the only thing that reaches the cloud bridge or the licensed local state.
- Photos are redrawn on a canvas and saved as JPEG: EXIF, GPS and camera data are dropped, the longest side is at most 1600px, and the file is brought under about 400 KB.
- Photos work offline and do not depend on the license runtime. Mentor review in the cloud workspace does not show photos.
- Back up photos writes `mentoro-photos-YYYY-MM-DD.json`; Restore merges it by id. The normal logbook backup does not include photos.
- Browsers can clear site data (iOS Safari after about 7 days without use, or when storage is cleared). The page requests persistent storage but that is not guaranteed, so the gallery tells the trainee to back up.

## Adding it to a new logbook
Put `<input type="hidden" name="photoIds">` in the entry form markup (and repopulate it from `existing.photoIds` when editing if the form is not repopulated generically). Nothing else is needed: the module finds the field and builds the box.
