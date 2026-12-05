import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../public/logbooks/ophthalmology-student/index.html");
const app = read("../public/logbooks/ophthalmology-student/app.js");
const content = JSON.parse(read("../public/logbooks/ophthalmology-student/content.json"));
const migration = read("../supabase/migrations/20261129250000_register_ophthalmology_student_html_logbook.sql");
const seedMigration = read("../supabase/migrations/20261129250100_seed_ophthalmology_student_html_logbook_draft.sql");
const manifest = read("../src/specialties/ophthalmology-student/manifest.js");

assert.match(html, /<script src="\.\/app\.js" defer><\/script>/,
  "Ophthalmology (student) page must load its central runtime.");
assert.match(html, /id="mentorReviewPanel"/,
  "Ophthalmology (student) page must provide the shared mentor review slot.");
assert.match(html, /patient-identifying information/i,
  "The privacy warning must be visible.");

assert.equal(content.specialty, "ophthalmology-student");
assert.equal(content.roadmap.length, 157,
  "All 157 roadmap items must be preserved: the 141 student items plus the 16 advanced items folded in from the clinical draft on 2026-12-05.");
assert.deepEqual(
  content.roadmap.reduce((counts, row) => {
    counts[row[1]] = (counts[row[1]] || 0) + 1;
    return counts;
  }, {}),
  { Core: 89, Expanded: 50, Advanced: 18 },
  "Tier distribution must match the merged catalogue."
);
assert.equal(new Set(content.roadmap.map((row) => row[0])).size, 157,
  "Roadmap item titles must remain unique.");
for (const row of content.roadmap) {
  assert.equal(row.length, 4, "Each roadmap item must retain item, tier, depth, and frequency.");
  assert.ok(["Core", "Expanded", "Advanced"].includes(row[1]));
  assert.ok(["Observed", "Discussion", "Performed under supervision"].includes(row[2]));
  assert.ok(["Single", "Repeated"].includes(row[3]));
}
assert.equal(content.groups.length, 10, "All source roadmap groups must be retained.");
const covered = new Set();
for (const group of content.groups) {
  const start = content.roadmap.findIndex((row) => row[0] === group.start);
  const end = group.end ? content.roadmap.findIndex((row) => row[0] === group.end) : content.roadmap.length;
  assert.ok(start >= 0 && end > start, `Invalid roadmap boundary for ${group.id}`);
  for (let index = start; index < end; index++) {
    assert.ok(!covered.has(index), `Roadmap group overlap at source row ${index}`);
    covered.add(index);
  }
}
assert.equal(covered.size, 157, "Roadmap groups must cover all 157 items exactly once.");
assert.equal(content.patientJourney.length, 9, "All patient-journey prompts must be retained.");
assert.equal(content.clinicalInterpretation.length, 5,
  "All clinical-interpretation prompts must be retained.");

assert.equal(Object.keys(content.emergencyTemplates).length, 6,
  "All six emergency templates must be preserved.");
for (const [name, template] of Object.entries(content.emergencyTemplates)) {
  assert.ok(template.redFlags.length >= 3, `${name}: red flags must be present.`);
  assert.ok(template.ddx.length >= 3, `${name}: differentials must be present.`);
  assert.ok(template.investigations.length >= 3, `${name}: investigations must be present.`);
}

for (const messageType of [
  "MENTORO_LOGBOOK_READY",
  "MENTORO_LOGBOOK_STATE_CHANGED",
  "MENTORO_LOGBOOK_LOAD_STATE",
  "MENTORO_LOGBOOK_LOAD_REVIEWS",
  "MENTORO_LOGBOOK_MENTOR_REVIEW",
  "MENTORO_LOGBOOK_MENTOR_REVIEW_RESULT",
  "MENTORO_LOGBOOK_SET_READ_ONLY",
  "MENTORO_LOGBOOK_SAVE_RESULT"
]) {
  assert.ok(app.includes(messageType), `Missing platform bridge message: ${messageType}`);
}
assert.match(app, /mentoro_training_.*_ophthalmology-student_/,
  "Local cache must be namespaced to the logbook instance and specialty.");
assert.match(app, /function newId\(\)/,
  "Every saved item must have a stable ID for mentor review integrity.");
assert.match(app, /if \(readOnlyMode\).*Backup export is disabled in read-only views/s,
  "Backup export must be blocked in read-only mode.");
assert.match(app, /if \(readOnlyMode\) return;/,
  "Read-only mode must prevent entry mutations.");
assert.doesNotMatch(app, /mentorVerified/,
  "Trainees must not be able to self-mark mentor verification.");
assert.match(app, /content\.roadmap\.length !== 157/,
  "Runtime must validate the exact Ophthalmology (student) roadmap size.");
assert.match(app, /content\.emergencyTemplates\)\.length !== 6/,
  "Runtime must validate all six emergency templates.");
assert.match(app, /coveredIndexes\.size !== content\.roadmap\.length/,
  "Runtime must reject incomplete or overlapping roadmap grouping.");
assert.match(app, /group\.id === "systemic"/,
  "Patient-journey prompts must attach to the final (Systemic Disease, Safety & Practice) group.");

for (const fn of [
  "app_private.admin_assign_trainee_enrollment_logbook",
  "app_private.admin_publish_logbook_template_version",
  "app_private.get_my_logbook_html_item_reviews",
  "app_private.get_my_logbook_html_state",
  "app_private.guard_logbook_template_version_schema",
  "app_private.mentor_review_html_logbook_item",
  "app_private.save_my_logbook_html_state"
]) {
  assert.ok(migration.includes(fn), `Migration must extend ${fn}`);
}
assert.ok(migration.includes("quote_literal('/logbooks/ophthalmology-student/index.html')"),
  "Ophthalmology (student) must be appended after the ENT route in every allowlist.");
assert.ok(migration.includes("quote_literal('/logbooks/ophthalmology-student/index.html')"),
  "Ophthalmology (student) path must be added to every allowlist.");

assert.ok(seedMigration.includes("'ophthalmology-student-html'"));
assert.ok(seedMigration.includes("'DRAFT'"));
assert.ok(seedMigration.includes("false,"));
assert.ok(seedMigration.includes("s.slug = 'ophthalmology-student'"));
assert.ok(seedMigration.includes("bound to a different specialty"));
assert.ok(seedMigration.includes("'/logbooks/ophthalmology-student/index.html'"));
assert.ok(seedMigration.includes("DRAFT: ophthalmologist review of Tier, Depth, Frequency"));
assert.ok(seedMigration.includes("INSERT INTO public.specialties"),
  "The Ophthalmology (student) specialty row is not in the core schema and must be created by the seed.");
assert.ok(seedMigration.includes("not clinician-reviewed"),
  "The seed must say the roadmap is not clinician-reviewed.");

assert.match(manifest, /lifecycle: "published"/,
  "Ophthalmology is the single published ophthalmology specialty since the 2026-12-05 merge.");
assert.match(manifest, /htmlPath: "\/logbooks\/ophthalmology-student\/index\.html"/,
  "Ophthalmology (student) manifest must point at its central runtime.");
assert.match(manifest, /readOnlyMentorReview: true/);

console.log("Ophthalmology (student) runtime contract passed: 157 roadmap items, 10 groups, six emergency templates, and central bridge.");
