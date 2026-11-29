import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../public/logbooks/orthopedics/index.html");
const app = read("../public/logbooks/orthopedics/app.js");
const content = JSON.parse(read("../public/logbooks/orthopedics/content.json"));
const migration = read("../supabase/migrations/20261129210000_register_orthopedics_html_logbook.sql");
const seedMigration = read("../supabase/migrations/20261129210100_seed_orthopedics_html_logbook_draft.sql");
const manifest = read("../src/specialties/orthopedics/manifest.js");

assert.match(html, /<script src="\.\/app\.js" defer><\/script>/,
  "Orthopedics page must load its central runtime.");
assert.match(html, /id="mentorReviewPanel"/,
  "Orthopedics page must provide the shared mentor review slot.");
assert.match(html, /patient-identifying information/i,
  "The privacy warning must be visible.");

assert.equal(content.specialty, "orthopedics");
assert.equal(content.roadmap.length, 143, "All 143 source roadmap items must be preserved.");
assert.deepEqual(
  content.roadmap.reduce((counts, row) => {
    counts[row[1]] = (counts[row[1]] || 0) + 1;
    return counts;
  }, {}),
  { Core: 71, Expanded: 54, Advanced: 18 },
  "Source tier distribution must remain unchanged."
);
assert.equal(new Set(content.roadmap.map((row) => row[0])).size, 143,
  "Roadmap item titles must remain unique.");
for (const row of content.roadmap) {
  assert.equal(row.length, 4, "Each roadmap item must retain item, tier, depth, and frequency.");
  assert.ok(["Core", "Expanded", "Advanced"].includes(row[1]));
  assert.ok(["Observed", "Discussion", "Performed under supervision"].includes(row[2]));
  assert.ok(["Single", "Repeated"].includes(row[3]));
}
assert.equal(content.groups.length, 15, "All source roadmap groups must be retained.");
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
assert.equal(covered.size, 143, "Roadmap groups must cover all 143 source items exactly once.");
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
assert.match(app, /mentoro_training_.*_orthopedics_/,
  "Local cache must be namespaced to the logbook instance and specialty.");
assert.match(app, /function newId\(\)/,
  "Every saved item must have a stable ID for mentor review integrity.");
assert.match(app, /if \(readOnlyMode\).*Backup export is disabled in read-only views/s,
  "Backup export must be blocked in read-only mode.");
assert.match(app, /if \(readOnlyMode\) return;/,
  "Read-only mode must prevent entry mutations.");
assert.doesNotMatch(app, /mentorVerified/,
  "Trainees must not be able to self-mark mentor verification.");
assert.match(app, /content\.roadmap\.length !== 143/,
  "Runtime must validate the exact Orthopedics roadmap size.");
assert.match(app, /content\.emergencyTemplates\)\.length !== 6/,
  "Runtime must validate all six emergency templates.");
assert.match(app, /coveredIndexes\.size !== content\.roadmap\.length/,
  "Runtime must reject incomplete or overlapping roadmap grouping.");
assert.match(app, /group\.id === "nerve"/,
  "Patient-journey prompts must attach to the source Nerve, Vascular & Rehabilitation group.");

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
assert.ok(migration.includes("quote_literal('/logbooks/ophthalmology/index.html')"),
  "Orthopedics must be appended directly after the Ophthalmology route in every allowlist.");
assert.ok(migration.includes("quote_literal('/logbooks/orthopedics/index.html')"),
  "Orthopedics path must be added to every allowlist.");

assert.ok(seedMigration.includes("'orthopedics-html'"));
assert.ok(seedMigration.includes("'DRAFT'"));
assert.ok(seedMigration.includes("false,"));
assert.ok(seedMigration.includes("s.slug = 'orthopedics'"));
assert.ok(seedMigration.includes("bound to a different specialty"));
assert.ok(seedMigration.includes("'/logbooks/orthopedics/index.html'"));
assert.ok(seedMigration.includes("DRAFT: orthopedic surgeon review of Tier, Depth, Frequency"));
assert.ok(seedMigration.includes("INSERT INTO public.specialties"),
  "The Orthopedics specialty row is not in the core schema and must be created by the seed.");
assert.ok(seedMigration.includes("not clinician-reviewed"),
  "The seed must say the roadmap is not clinician-reviewed.");

assert.match(manifest, /lifecycle: "draft"/,
  "Orthopedics must remain non-assignable pending clinical review.");
assert.match(manifest, /htmlPath: "\/logbooks\/orthopedics\/index\.html"/,
  "Orthopedics manifest must point at its central runtime.");
assert.match(manifest, /readOnlyMentorReview: true/);

console.log("Orthopedics runtime contract passed: 143 roadmap items, 15 groups, six emergency templates, and central bridge.");
