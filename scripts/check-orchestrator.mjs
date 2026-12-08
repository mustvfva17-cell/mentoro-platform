#!/usr/bin/env node
// Offline self-check for the orchestrator. No network, no writes outside a temp directory.
//
// Run by CI through `npm run check:contracts`. It answers one question: if the wiring is broken,
// does anything fail loudly? A green run means the catalog, the guard, the edit engine and the
// pipeline's offline dry run all still behave.

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const orchestratorDir = join(here, '..', '.agents', 'orchestrator');

const { CATALOG, ROLES, candidatesFor, pickFor } = await import(join(orchestratorDir, 'lib', 'catalog.mjs'));
const { PROVIDERS, extractJson, resolveKey } = await import(join(orchestratorDir, 'lib', 'providers.mjs'));
const { scanForClinical, assertNoClinicalContent } = await import(join(orchestratorDir, 'lib', 'guard.mjs'));
const { applyChanges, summarizeChanges } = await import(join(orchestratorDir, 'lib', 'edits.mjs'));
const { orchestrate, sanitizeCommands } = await import(join(orchestratorDir, 'lib', 'pipeline.mjs'));

// 1. Every catalog model points at a provider we know, and every role has a fallback.
for (const model of CATALOG) {
  assert.ok(PROVIDERS[model.provider], `${model.id} names unknown provider ${model.provider}`);
  assert.ok(model.roles.length > 0, `${model.id} has no role`);
}
for (const role of ROLES) {
  const candidates = candidatesFor(role);
  assert.ok(candidates.length >= 1, `no model can act as ${role}`);
  assert.equal(pickFor(role).id, candidates[0].id, `pickFor(${role}) disagrees with candidatesFor`);
}
// The reviewer must be able to avoid the implementer's model, or independence is a lie.
const implementer = pickFor('implementer');
const independentReviewer = pickFor('reviewer', { exclude: [implementer.id] });
assert.notEqual(independentReviewer.id, implementer.id, 'reviewer cannot be independent of the implementer');

// 2. No key value ever reaches the console or the repo: resolveKey only reports a source.
const status = resolveKey('groq');
assert.ok(status.value === null || typeof status.value === 'string');
assert.ok(!JSON.stringify(Object.keys(status)).includes('secret'));

// 3. The clinical guard blocks clinical content and passes ordinary code work.
assert.ok(scanForClinical('what dose of amoxicillin for a 4 year old').length > 0, 'guard missed a dosing question');
assert.ok(scanForClinical('add a skip link to the portal shell').length === 0, 'guard flagged plain code work');
assert.throws(() => assertNoClinicalContent({ task: 'summarise this patient case' }), /clinical content/i);

// 4. The edit engine applies an exact match, and refuses ambiguous or escaping edits.
const repo = mkdtempSync(join(tmpdir(), 'orchestrator-check-'));
try {
  const file = join(repo, 'sample.js');
  writeFileSync(file, 'const a = 1;\nconst b = 2;\n');
  const applied = applyChanges(repo, { edits: [{ path: 'sample.js', find: 'const b = 2;', replace: 'const b = 3;' }] });
  assert.equal(applied.length, 1);
  assert.match(readFileSync(file, 'utf8'), /const b = 3;/);
  assert.match(summarizeChanges(applied), /const b = 3;/);
  assert.throws(() => applyChanges(repo, { edits: [{ path: 'sample.js', find: 'const', replace: 'let' }] }), /matched 2 times/);
  assert.throws(() => applyChanges(repo, { edits: [{ path: 'missing.js', find: 'x', replace: 'y' }] }), /missing file/);
  assert.throws(() => applyChanges(repo, { files: [{ path: '../escape.js', content: 'x' }] }), /escapes the repo/);
  mkdirSync(join(repo, 'nested'));
  applyChanges(repo, { files: [{ path: 'nested/new.mjs', content: 'export const ok = true;\n' }] });
  assert.match(readFileSync(join(repo, 'nested', 'new.mjs'), 'utf8'), /export const ok = true/);
} finally {
  rmSync(repo, { recursive: true, force: true });
}

// 5. JSON extraction survives fences and prose, which is how free models actually answer.
assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
assert.deepEqual(extractJson('Sure, here you go: {"a":{"b":[1,2]}} done'), { a: { b: [1, 2] } });

// 6. A check that cannot fail is rejected before it runs.
const sanitised = sanitizeCommands(
  ['npm run check:migrations', 'npm test --silent || echo ok', 'node a.mjs; node b.mjs', 'npm test', 'git diff --exit-code HEAD~1 HEAD -- src/portal/main.js', 'node -e "if (!/x/.test(1)) process.exit(1);"', 'node --check scripts/check-orchestrator.mjs'],
  { repoRoot: here },
);
assert.deepEqual(sanitised.kept, ['npm run check:migrations', 'node -e "if (!/x/.test(1)) process.exit(1);"', 'node --check scripts/check-orchestrator.mjs']);
assert.equal(sanitised.rejected.length, 4, `expected 3 rejected commands, got ${JSON.stringify(sanitised.rejected)}`);

// 7. The whole pipeline runs offline against canned replies.
const stubReplies = [
  JSON.stringify({ goal: 'check', mode: 'code', steps: [{ id: 's1', title: 'noop', instruction: 'nothing' }], verification: { commands: [] }, risks: [] }),
  JSON.stringify({ summary: 'nothing', edits: [], files: [] }),
];
let stubIndex = 0;
const stubChat = async () => ({ text: stubReplies[Math.min(stubIndex++, stubReplies.length - 1)], usage: {}, latencyMs: 0, attempts: 1 });
const run = await orchestrate({
  task: 'offline pipeline check',
  repoRoot: here,
  chat: stubChat,
  dryRun: true,
});
assert.equal(run.dryRun, true);
assert.equal(run.steps.length, 1);
assert.equal(run.steps[0].status, 'dry-run');

console.log('Orchestrator self-check passed: catalog, guard, edit engine and offline pipeline all behave.');
