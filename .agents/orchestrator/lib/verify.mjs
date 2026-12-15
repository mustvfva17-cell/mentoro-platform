// The verifier: deterministic checks, not another model's opinion.
//
// For code work the pipeline runs real commands (node --check on every changed JS file, then any
// --verify command the caller passed, then the repo's own contract suite if asked). A model only
// gets involved after a failure, to explain the cause to the implementer.

import { spawnSync } from 'node:child_process';

// These run on every pass, whether or not the caller asked for them and whether or not the
// planner proposed them. A pass that writes SQL cannot merge without the schema and contract
// checks; a pass that writes anything at all cannot merge with a broken contract suite.
const ALWAYS = [
  'npm run check:migrations',
  'node scripts/check-migration-schema-refs.mjs',
  'npm run check:contracts',
];

export function defaultCommands(paths) {
  const commands = [...ALWAYS];
  for (const path of paths) {
    if (/\.(mjs|cjs|js)$/.test(path)) commands.push(`node --check ${path}`);
  }
  return commands;
}

export function runCommand(command, { cwd, timeoutMs = 180_000 } = {}) {
  const started = Date.now();
  const result = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, CI: '1', NO_COLOR: '1' },
  });
  const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
  return {
    command,
    ok: result.status === 0,
    status: result.status,
    ms: Date.now() - started,
    tail: output.split('\n').slice(-40).join('\n'),
  };
}

export function runVerification(commands, { cwd } = {}) {
  const results = [];
  for (const command of commands) {
    const result = runCommand(command, { cwd });
    results.push(result);
    if (!result.ok) break; // stop at the first failure: later failures are usually noise from it
  }
  return {
    ok: results.every((result) => result.ok),
    commands: results,
  };
}
