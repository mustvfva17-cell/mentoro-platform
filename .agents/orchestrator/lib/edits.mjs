// Applying what a model says it changed, and refusing anything that is not a real edit.
//
// Models are bad at whole-file rewrites of a 3000-line file and good at "replace exactly this
// text with exactly that". So the implementer contract has two shapes:
//   edits: [{ path, find, replace }]   preferred for existing files
//   files: [{ path, content }]         for new or small files
// An edit is applied only when `find` appears exactly once. Zero matches or several matches is
// a hard failure, not something to guess around: a wrong guess here edits the user's product.

import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve, isAbsolute, relative } from 'node:path';

function safePath(repoRoot, path) {
  if (!path || typeof path !== 'string') throw new Error('Edit without a path.');
  if (isAbsolute(path)) throw new Error(`Absolute path refused: ${path}`);
  const root = resolve(repoRoot);
  const full = resolve(root, path);
  const rel = relative(root, full);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`Path escapes the repo: ${path}`);
  return { full, rel };
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

export function applyChanges(repoRoot, { edits = [], files = [] } = {}) {
  const applied = [];
  for (const edit of edits) {
    const { full, rel } = safePath(repoRoot, edit.path);
    if (!existsSync(full)) throw new Error(`Edit targets a missing file: ${rel}`);
    const before = readFileSync(full, 'utf8');
    const find = edit.find ?? '';
    const replace = edit.replace ?? '';
    if (!find.trim()) throw new Error(`Empty find block for ${rel}`);
    const count = countOccurrences(before, find);
    if (count !== 1) {
      throw new Error(`find block for ${rel} matched ${count} times (need exactly 1): "${find.slice(0, 80)}"`);
    }
    const after = before.replace(find, replace);
    writeFileSync(full, after);
    applied.push({ kind: 'edit', path: rel, before, after, find, replace });
  }
  for (const file of files) {
    const { full, rel } = safePath(repoRoot, file.path);
    const before = existsSync(full) ? readFileSync(full, 'utf8') : null;
    if (typeof file.content !== 'string') throw new Error(`No content for ${rel}`);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, file.content);
    applied.push({ kind: 'write', path: rel, before, after: file.content });
  }
  if (!applied.length) throw new Error('The implementer returned no edits and no files.');
  return applied;
}

// A compact, readable diff for the reviewer and the run log. Whole-file replacements are shown
// as a bounded excerpt so a 3000-line file cannot eat the reviewer's token budget.
export function summarizeChanges(applied, { maxChars = 6000 } = {}) {
  const parts = [];
  for (const change of applied) {
    if (change.kind === 'edit') {
      parts.push(`--- ${change.path} (replace)\n- ${change.find.trim().split('\n').join('\n- ')}\n+ ${change.replace.trim().split('\n').join('\n+ ')}`);
    } else {
      const lines = change.after.split('\n');
      const shown = lines.slice(0, 40).join('\n');
      parts.push(`--- ${change.path} (${change.before === null ? 'new file' : 'rewritten'}, ${lines.length} lines)\n${shown}${lines.length > 40 ? '\n…' : ''}`);
    }
  }
  const text = parts.join('\n\n');
  return text.length > maxChars ? `${text.slice(0, maxChars)}\n… (diff truncated)` : text;
}

// Restore every touched file to the state before the first change to it. Grouping by path
// matters: two edits to one file must restore the original once, not the intermediate text.
export function revertChanges(repoRoot, applied) {
  const firstBefore = new Map();
  for (const change of applied) {
    if (!firstBefore.has(change.path)) firstBefore.set(change.path, change.before);
  }
  for (const [path, before] of firstBefore) {
    const { full } = safePath(repoRoot, path);
    if (before === null) {
      try { unlinkSync(full); } catch { /* already gone */ }
      continue;
    }
    writeFileSync(full, before);
  }
  return [...firstBefore.keys()];
}

export function touchedPaths(applied) {
  return [...new Set(applied.map((change) => change.path))];
}

export function snapshot(applied) {
  return applied.map((change) => ({ path: change.path, before: change.before, after: change.after, kind: change.kind }));
}

// Used by the self-check and by `--dry-run`: read a file region for a prompt without loading
// a whole large file.
export function readRegion(repoRoot, path, start, end) {
  const { full, rel } = safePath(repoRoot, path);
  const text = readFileSync(full, 'utf8');
  const lines = text.split('\n');
  const from = Math.max(0, (start || 1) - 1);
  const to = Math.min(lines.length, end || lines.length);
  return { path: rel, start: from + 1, end: to, total: lines.length, text: lines.slice(from, to).join('\n') };
}

export { join };
