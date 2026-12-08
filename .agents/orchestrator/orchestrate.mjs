#!/usr/bin/env node
// Mentoro orchestration CLI.
//
//   node .agents/orchestrator/orchestrate.mjs --task "what you want done" \
//     --context src/portal/main.js:3180-3200 --verify "npm run check:migrations"
//
// Options
//   --task <text>            The job. Required unless --models or --self-check.
//   --repo <dir>             Repo root. Default: current directory.
//   --context <path[:a-b]>   File or line range handed to the models. Repeatable.
//   --verify <command>       Extra check run from the repo root. Repeatable.
//   --rounds <n>             Max implement/review rounds per step. Default 2.
//   --repairs <n>            Max verifier-driven repair rounds. Default 1.
//   --out <dir>              Artifact directory. Default .agents/orchestrator/runs/<stamp>.
//   --key-file <path>        Read the provider key from this file instead of the vault.
//   --max-calls <n>          Hard cap on model calls. Default 40.
//   --max-tokens <n>         Hard cap on total tokens. Default 200000.
//   --allow-clinical         Skip the clinical-content guard. Logged in the run. Avoid.
//   --dry-run                Exercise the pipeline with canned replies, no network, no edits.
//   --models                 Print the model inventory and which entries answer today.
//   --json                   Print the run record as JSON.
//
// Exit code 0 means the run completed and every check passed.

import { resolve, join } from 'node:path';
import { readRegion } from './lib/edits.mjs';
import { orchestrate, renderResult } from './lib/pipeline.mjs';
import { Budget, makeChat, keySearchPaths, providerStatus, PROVIDERS, resolveKey } from './lib/providers.mjs';
import { describeCatalog, ROLES, candidatesFor } from './lib/catalog.mjs';

function parseArgs(argv) {
  const options = { context: [], verify: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => {
      const value = argv[index + 1];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      index += 1;
      return value;
    };
    switch (arg) {
      case '--task': options.task = next(); break;
      case '--repo': options.repo = next(); break;
      case '--context': options.context.push(next()); break;
      case '--verify': options.verify.push(next()); break;
      case '--rounds': options.rounds = Number(next()); break;
      case '--repairs': options.repairs = Number(next()); break;
      case '--out': options.out = next(); break;
      case '--key-file': options.keyFile = next(); break;
      case '--max-calls': options.maxCalls = Number(next()); break;
      case '--max-tokens': options.maxTokens = Number(next()); break;
      case '--allow-clinical': options.allowClinical = true; break;
      case '--dry-run': options.dryRun = true; break;
      case '--models': options.models = true; break;
      case '--keys': options.keys = true; break;
      case '--json': options.json = true; break;
      case '--help':
      case '-h': options.help = true; break;
      default:
        throw new Error(`Unknown option ${arg}`);
    }
  }
  return options;
}

function parseContext(repoRoot, spec) {
  const match = /^(.*?)(?::(\d+)(?:-(\d+))?)?$/.exec(spec);
  const path = match[1];
  const start = match[2] ? Number(match[2]) : undefined;
  const end = match[3] ? Number(match[3]) : undefined;
  const region = readRegion(repoRoot, path, start, end);
  return { ...region, spec };
}

// Canned replies so the pipeline can be exercised offline: same shapes the real models return.
function stubChat() {
  const replies = [
    JSON.stringify({
      goal: 'offline dry run',
      mode: 'code',
      steps: [{ id: 's1', role: 'implementer', title: 'Dry-run step', instruction: 'Return a no-op edit.', acceptance: ['dry run only'] }],
      verification: { commands: [], notes: 'dry run' },
      risks: [],
    }),
    JSON.stringify({ summary: 'Dry run: nothing was written.', edits: [], files: [{ path: '.agents/orchestrator/.dry-run', content: 'dry run\n' }] }),
  ];
  let index = 0;
  return async () => {
    const text = replies[Math.min(index, replies.length - 1)];
    index += 1;
    return { text, usage: { prompt_tokens: 0, completion_tokens: 0 }, model: 'stub', latencyMs: 0, attempts: 1 };
  };
}

// `--keys` answers one question: did the pipeline find a key, and if not, where did it look?
// The vault file lands in the box that runs this script, so a path checked from any other shell
// looks missing while it is really there.
function printKeys() {
  const lines = [];
  lines.push(`This script is running from ${process.cwd()}, home ${process.env.HOME}.`);
  lines.push('Key files live in this box home (~/.vault). `tools vault write-file` runs in the tools box but writes here, so a path checked from any other shell looks missing.');
  lines.push('');
  for (const provider of Object.keys(PROVIDERS)) {
    const resolved = resolveKey(provider);
    const search = keySearchPaths(provider);
    lines.push(`${provider}: ${resolved.value ? `ready (${resolved.source.replace(/[^:]+$/, '<redacted>')})` : 'NO KEY'}`);
    if (!resolved.value) {
      lines.push(`  vault directory ${search.vaultDir}: ${search.vaultExists ? 'exists' : 'does not exist in this box'}`);
      const vaultFiles = search.paths.filter((item) => item.source === 'vault');
      lines.push(`  vault files matching this provider: ${vaultFiles.length ? vaultFiles.map((item) => item.path).join(', ') : 'none'}`);
      lines.push(`  fix: in a shell in THIS box, run: tools vault write-file --name "<vault item name>" --key password --return-channel whatsapp`);
      lines.push(`       then retry. Or export ${PROVIDERS[provider].keyEnv}=<key> in the same shell.`);
    }
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

async function printModels({ json }) {
  const inventory = providerStatus();
  const catalog = describeCatalog();
  const live = {};
  for (const item of inventory) {
    if (!item.configured) continue;
    const provider = PROVIDERS[item.provider];
    const resolved = resolveKey(item.provider);
    try {
      const response = await fetch(`${provider.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${resolved.value}` },
        signal: AbortSignal.timeout(20_000),
      });
      const body = await response.json();
      live[item.provider] = {
        status: response.status,
        models: (body.data || []).map((model) => model.id).sort(),
      };
    } catch (error) {
      live[item.provider] = { status: 'error', error: error.message };
    }
  }
  const report = { inventory, catalog, roles: ROLES, live };
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }
  const lines = [];
  lines.push('Providers');
  for (const item of inventory) {
    lines.push(`  ${item.provider.padEnd(11)} ${item.configured ? 'ready' : 'no key'}${item.configured ? ` (key from ${item.keySource})` : ` — ${item.reason}`}`);
  }
  lines.push('');
  lines.push('Catalog');
  for (const model of catalog) {
    const present = Object.entries(live).some(([, value]) => (value.models || []).some((id) => id.replace(/^models\//, '') === model.id));
    lines.push(`  ${present ? 'live' : '    '} ${model.id.padEnd(32)} ${model.roles.join(',').padEnd(42)} ${model.notes}`);
  }
  for (const [provider, value] of Object.entries(live)) {
    lines.push('');
    lines.push(`${provider}: HTTP ${value.status}, ${(value.models || []).length} models answer today`);
    if (value.error) lines.push(`  error: ${value.error}`);
    const known = new Set(catalog.map((model) => model.id));
    const extra = (value.models || []).map((id) => id.replace(/^models\//, '')).filter((id) => !known.has(id));
    if (extra.length) lines.push(`  other models: ${extra.join(', ')}`);
  }
  lines.push('');
  for (const role of ROLES) {
    lines.push(`  ${role}: ${candidatesFor(role).map((model) => model.id).join(' → ')}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

function usage() {
  process.stdout.write(`Usage: node .agents/orchestrator/orchestrate.mjs --task "..." [options]\nRun with --models to see the model inventory, or --help for the option list.\n`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { usage(); return 0; }
  if (options.keys) { printKeys(); return 0; }
  if (options.models) { await printModels(options); return 0; }
  if (!options.task) { usage(); return 2; }

  const repoRoot = resolve(options.repo || process.cwd());
  const contexts = options.context.map((spec) => parseContext(repoRoot, spec));
  const budget = new Budget({ maxCalls: options.maxCalls, maxTokens: options.maxTokens });
  const chat = options.dryRun
    ? stubChat()
    : makeChat({ budget, log: (event) => { if (event.event === 'retry') process.stderr.write(`retry ${event.model} (${event.status}), waiting ${Math.round((event.waitMs || 0) / 1000)}s\n`); } });

  const run = await orchestrate({
    task: options.task,
    repoRoot,
    contexts,
    verifyCommands: options.verify,
    maxReviewRounds: options.rounds || 2,
    maxRepairRounds: options.repairs ?? 1,
    allowClinical: Boolean(options.allowClinical),
    chat,
    outDir: options.out ? resolve(options.out) : undefined,
    dryRun: Boolean(options.dryRun),
    log: (event) => {
      if (options.json) return;
      if (event.event === 'plan') process.stderr.write(`plan: ${event.steps} step(s) — ${event.goal}\n`);
      if (event.event === 'verify') process.stderr.write(`verify: ${event.ok ? 'passed' : 'failed'}\n`);
    },
  });

  if (options.json) {
    process.stdout.write(`${JSON.stringify(run, null, 2)}\n`);
  } else {
    process.stdout.write(`${renderResult(run)}\n`);
    if (run.artifacts) process.stdout.write(`\nArtifacts: ${join(run.artifacts, 'run.json')}\n`);
  }
  return run.ok ? 0 : 1;
}

main().then((code) => { process.exitCode = code; }).catch((error) => {
  process.stderr.write(`orchestrator: ${error.message}\n`);
  process.exitCode = 1;
});
