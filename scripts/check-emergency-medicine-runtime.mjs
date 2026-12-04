import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../public/logbooks/emergency-medicine/index.html");
const app = read("../public/logbooks/emergency-medicine/app.js");
const content = JSON.parse(read("../public/logbooks/emergency-medicine/content.json"));
const standalone = JSON.parse(read("../vercel-logbooks/emergency-medicine/content.json"));
const migration = read("../supabase/migrations/20261203160000_register_emergency_medicine_html_logbook.sql");
const seedMigration = read("../supabase/migrations/20261203160100_seed_emergency_medicine_html_logbook_draft.sql");
const manifest = read("../src/specialties/emergency-medicine/manifest.js");

assert.match(html, /<script src="\.\/app\.js" defer><\/script>/,
  "The Emergency Medicine page must load its central runtime.");
assert.match(html, /id="mentorReviewPanel"/,
  "The Emergency Medicine page must provide the shared mentor review slot.");
assert.match(html, /patient-identifying information/i,
  "The privacy warning must be visible.");

assert.equal(content.specialty, "emergency-medicine");
assert.deepEqual(content, standalone,
  "The platform preview and the licensed standalone must serve the same catalogue.");
assert.equal(content.roadmap.length, 144, "All 144 curriculum roadmap items must be preserved.");
assert.equal(new Set(content.roadmap.map((row) => row[0])).size, 144,
  "Roadmap item titles must remain unique.");
for (const row of content.roadmap) {
  assert.equal(row.length, 4, "Each roadmap item must retain item, tier, depth, and frequency.");
  assert.ok(["Core", "Expanded", "Advanced"].includes(row[1]));
  assert.ok(["Observed", "Discussion", "Performed under supervision"].includes(row[2]));
  assert.ok(["Single", "Repeated"].includes(row[3]));
}
assert.equal(content.groups.length, 17, "All 17 curriculum roadmap groups must be retained.");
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
assert.equal(covered.size, 144, "Roadmap groups must cover all 144 items exactly once.");

// Provenance is the reason this logbook exists: every roadmap row keeps its own
// source lines, curriculum group and (for Core rows) its exposure floor.
assert.equal(content.items.length, 144, "Every roadmap row must keep its provenance record.");
assert.equal(new Set(content.items.map((item) => item.index)).size, 144,
  "Provenance records must map one-to-one onto roadmap rows.");
for (const item of content.items) {
  assert.ok(Number.isInteger(item.index) && item.index >= 0 && item.index < 144,
    `${item.id}: provenance record out of roadmap range.`);
  assert.ok(item.source && String(item.source).trim().length > 0, `${item.id}: source line missing.`);
  assert.ok(item.group && item.groupLabel, `${item.id}: curriculum group missing.`);
}
const floored = content.items.filter((item) => item.minExposure && typeof item.minExposure === "object");
assert.equal(floored.length, 74, "Every Core item must keep its exposure floor.");
for (const item of floored) {
  assert.equal(content.roadmap[item.index][1], "Core",
    `${item.id}: an exposure floor is only expected on a Core row.`);
}
assert.equal(Object.keys(content.guideCards || {}).length, 74, "All 74 Core guide cards must be kept.");
for (const title of Object.keys(content.guideCards || {})) {
  assert.ok(content.roadmap.some((row) => row[0] === title), `${title}: guide card without a roadmap row.`);
}
assert.ok(Array.isArray(content.patientJourney), "Patient-journey prompts must be an array.");
assert.ok(Array.isArray(content.clinicalInterpretation), "Clinical-interpretation prompts must be an array.");

assert.equal(Object.keys(content.emergencyTemplates).length, 28,
  "All 28 emergency templates must be preserved.");
let reused = 0;
for (const [name, template] of Object.entries(content.emergencyTemplates)) {
  assert.ok(template.redFlags.length >= 3, `${name}: red flags must be present.`);
  assert.ok(template.ddx.length >= 3, `${name}: differentials must be present.`);
  assert.ok(template.investigations.length >= 3, `${name}: investigations must be present.`);
  // firstSteps and verify are the fields the integration notes require the app to show.
  assert.ok(Array.isArray(template.firstSteps) && template.firstSteps.length >= 1,
    `${name}: first steps must be present.`);
  assert.ok(Array.isArray(template.verify) && template.verify.length >= 1,
    `${name}: specialist verification statements must be present.`);
  if (template.specialtyNote) reused += 1;
}
assert.equal(reused, 18, "The 18 reused templates must keep the specialty note naming their source logbook.");
assert.match(app, /name="firstSteps"/,
  "The emergency form must render first steps as a tick list.");
assert.match(app, /Verify with a specialist/,
  "The emergency form must show the specialist verification statements as a read-only note.");
assert.match(app, /item\.firstSteps = fd\.getAll\("firstSteps"\)/,
  "First steps must be saved with the emergency record.");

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
assert.match(app, /mentoro_training_.*_emergency-medicine_/,
  "Local cache must be namespaced to the logbook instance and specialty.");
assert.match(app, /function newId\(\)/,
  "Every saved item must have a stable ID for mentor review integrity.");
assert.match(app, /if \(readOnlyMode\) return;/,
  "Read-only mode must prevent entry mutations.");
assert.doesNotMatch(app, /mentorVerified/,
  "Trainees must not be able to self-mark mentor verification.");
assert.match(app, /content\.roadmap\.length !== 144/,
  "Runtime must validate the exact Emergency Medicine roadmap size.");
assert.match(app, /content\.emergencyTemplates\)\.length !== 28/,
  "Runtime must validate all 28 emergency templates.");
assert.match(app, /content\.groups\.length !== 17/,
  "Runtime must validate the exact roadmap group count.");
assert.match(app, /coveredIndexes\.size !== content\.roadmap\.length/,
  "Runtime must reject incomplete or overlapping roadmap grouping.");
assert.match(app, /group\.id === "em_approach"/,
  "Patient-journey prompts must attach to the Approach and Principles group.");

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
assert.ok(migration.includes("quote_literal('/logbooks/infectious-diseases/index.html')"),
  "Emergency Medicine must be appended directly after the Infectious Diseases route in every allowlist.");
assert.ok(migration.includes("quote_literal('/logbooks/emergency-medicine/index.html')"),
  "The new path must be added to every allowlist.");

assert.ok(seedMigration.includes("'emergency-medicine-html'"));
assert.ok(seedMigration.includes("'DRAFT'"));
assert.ok(seedMigration.includes("false,"));
assert.ok(seedMigration.includes("s.slug = 'emergency-medicine'"));
assert.ok(seedMigration.includes("bound to a different specialty"));
assert.ok(seedMigration.includes("'/logbooks/emergency-medicine/index.html'"));
assert.ok(seedMigration.includes("INSERT INTO public.specialties"),
  "The Emergency Medicine specialty row is created by the seed.");
assert.ok(seedMigration.includes("not clinician-reviewed"),
  "The seed must say the roadmap is not clinician-reviewed.");

assert.match(manifest, /lifecycle: "draft"/,
  "Emergency Medicine must remain non-assignable pending clinical review.");
assert.match(manifest, /htmlPath: "\/logbooks\/emergency-medicine\/index\.html"/,
  "The manifest must point at its central runtime.");
assert.match(manifest, /readOnlyMentorReview: true/);

console.log("Emergency Medicine runtime contract passed: 144 roadmap items with provenance, 17 groups, 28 emergency templates, and central bridge.");
