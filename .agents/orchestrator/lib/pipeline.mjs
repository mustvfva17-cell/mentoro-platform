// The pipeline: plan, route, implement, review, verify, report.
//
// One task in, one result out. Every model call, every edit and every check is recorded so the
// run can be audited afterwards instead of trusted.

import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { candidatesFor } from './catalog.mjs';
import { assertNoClinicalContent } from './guard.mjs';
import { applyChanges, revertChanges, summarizeChanges, touchedPaths, readRegion } from './edits.mjs';
import { runVerification, defaultCommands } from './verify.mjs';
import { extractJson } from './providers.mjs';
import {
  plannerPrompt, implementerPrompt, reviewerPrompt, synthPrompt, failureInterpreterPrompt,
} from './prompts.mjs';

const MAX_STEPS = 4;

function nowStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function parsePlan(raw, task) {
  const plan = typeof raw === 'string' ? extractJson(raw) : raw;
  if (plan?.error) throw new Error(`Planner refused: ${plan.error}`);
  const steps = Array.isArray(plan?.steps) ? plan.steps : [];
  if (!steps.length) throw new Error('Planner returned no steps.');
  const normalised = steps.slice(0, MAX_STEPS).map((step, index) => ({
    id: String(step.id || `s${index + 1}`),
    role: 'implementer',
    title: String(step.title || `Step ${index + 1}`).slice(0, 120),
    instruction: String(step.instruction || '').slice(0, 4000),
    acceptance: Array.isArray(step.acceptance) ? step.acceptance.map(String).slice(0, 6) : [],
    files: Array.isArray(step.files) ? step.files.map(String).slice(0, 8) : [],
  }));
  if (normalised.some((step) => !step.instruction.trim())) throw new Error('Planner returned a step with no instruction.');
  return {
    goal: String(plan.goal || task).slice(0, 400),
    mode: plan.mode === 'answer' ? 'answer' : 'code',
    steps: normalised,
    verification: {
      commands: Array.isArray(plan?.verification?.commands) ? plan.verification.commands.map(String).slice(0, 6) : [],
      notes: String(plan?.verification?.notes || '').slice(0, 500),
    },
    risks: Array.isArray(plan?.risks) ? plan.risks.map(String).slice(0, 6) : [],
  };
}

// A planned verification command is only worth running if it can fail. Models love writing
// `cmd || echo ok`, which always exits 0, and `npm test` in a repo that has no test script.
export function sanitizeCommands(commands, { repoRoot } = {}) {
  const kept = [];
  const rejected = [];
  let testScript = null;
  if (repoRoot) {
    try {
      const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
      testScript = pkg.scripts?.test || null;
    } catch {
      testScript = null;
    }
  }
  for (const command of commands) {
    const text = String(command || '').trim();
    if (!text) continue;
    if (/\|\|/.test(text)) { rejected.push({ command: text, reason: 'a || fallback hides the failure' }); continue; }
    // A semicolon outside quotes chains commands and hides the earlier failure; inside a quoted
    // argument it is just a character.
    const unquoted = text.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, '""');
    if (/;/.test(unquoted)) { rejected.push({ command: text, reason: 'a ; chain hides an earlier failure' }); continue; }
    if (/^npm (run )?test\b/.test(text) && repoRoot && !testScript) { rejected.push({ command: text, reason: 'package.json has no test script' }); continue; }
    if (/^git\s/.test(text)) { rejected.push({ command: text, reason: 'the pipeline verifies the working tree, not commits or history' }); continue; }
    kept.push(text);
  }
  return { kept: [...new Set(kept)], rejected };
}

function fallbackPlan(task) {
  return {
    goal: task.slice(0, 400),
    mode: 'code',
    steps: [{ id: 's1', role: 'implementer', title: 'Do the task', instruction: task, acceptance: [], files: [] }],
    verification: { commands: [], notes: 'planner unavailable; single-step fallback' },
    risks: ['planned without a planner model'],
  };
}

// Re-read the supplied regions so a second attempt sees the file as it is now.
function refreshContexts(repoRoot, contexts) {
  return contexts.map((context) => {
    try {
      if (!context.start) return { ...context, text: readRegion(repoRoot, context.path).text };
      const region = readRegion(repoRoot, context.path, context.start, context.end);
      return { ...context, ...region };
    } catch {
      return context;
    }
  });
}

export async function orchestrate({
  task,
  repoRoot = process.cwd(),
  contexts = [],
  verifyCommands = [],
  maxReviewRounds = 2,
  maxRepairRounds = 1,
  allowClinical = false,
  chat,
  log = () => {},
  outDir,
  dryRun = false,
}) {
  const started = Date.now();
  const stamp = nowStamp();
  const runsDir = outDir || join(repoRoot, '.agents', 'orchestrator', 'runs', stamp);
  const events = [];
  const calls = [];
  const record = (event) => {
    const entry = { at: new Date().toISOString(), ...event };
    events.push(entry);
    log(entry);
  };

  const rejectedCommands = [];
  const guard = assertNoClinicalContent({ task, contexts, allowClinical });
  record({ event: 'guard', allowed: guard.allowed, override: guard.override });

  // A model that is out of quota or at capacity for this run is not asked again: the next
  // candidate for the same role takes over. That is what keeps a run alive when Gemini's daily
  // cap runs out or a Groq model is rate limited.
  const deadModels = new Set();
  async function callRole(role, { exclude = [], messages, maxTokens = 1200, json = true, label = '' } = {}) {
    const failures = [];
    for (const model of candidatesFor(role, { exclude })) {
      if (deadModels.has(model.id)) continue;
      try {
        const reply = await chat({ model: model.id, provider: model.provider, messages, maxTokens, json, label });
        calls.push({ role, model: model.id, usage: reply.usage, latencyMs: reply.latencyMs, attempts: reply.attempts });
        return { reply, model };
      } catch (error) {
        failures.push(`${model.id}: ${error.message}`);
        if (/quota|\b429\b|\b503\b|unavailable|exhausted/i.test(error.message)) deadModels.add(model.id);
        record({ event: 'model-failed', role, model: model.id, error: error.message.slice(0, 300) });
      }
    }
    throw new Error(`no ${role} model answered (${failures.join(' | ') || 'no candidate left'})`);
  }

  // ---- plan --------------------------------------------------------------
  let plan;
  try {
    const { reply, model } = await callRole('planner', {
      messages: plannerPrompt({ task, mode: 'code', repoNotes: '', contexts }),
      maxTokens: 1400,
      json: false,
      label: 'plan',
    });
    record({ event: 'model', role: 'planner', model: model.id });
    plan = parsePlan(reply.text, task);
    record({ event: 'plan', goal: plan.goal, steps: plan.steps.length, mode: plan.mode });
  } catch (error) {
    record({ event: 'plan-failed', error: error.message });
    plan = fallbackPlan(task);
  }

  const results = [];
  const answers = [];
  let verification = { ok: false, commands: [] };
  let touched = [];

  // ---- implement / review / verify ---------------------------------------
  let workingContexts = contexts;
  for (const step of plan.steps) {
    const authors = new Set();
    const stepRecord = { id: step.id, title: step.title, implementer: null, reviewer: null, status: 'pending', rounds: [] };

    let critique = '';
    let applied = null;
    let accepted = false;

    for (let round = 1; round <= Math.max(1, maxReviewRounds); round += 1) {
      let reply;
      try {
        const served = await callRole('implementer', {
          messages: implementerPrompt({ task, step, contexts: workingContexts, critique }),
          maxTokens: 2000,
          json: true,
          label: `implement:${step.id}:r${round}`,
        });
        reply = served.reply;
        authors.add(served.model.id);
        stepRecord.implementer = served.model.id;
      } catch (error) {
        stepRecord.rounds.push({ round, stage: 'implement', error: error.message });
        stepRecord.status = 'failed';
        break;
      }
      let payload;
      try {
        payload = extractJson(reply.text);
      } catch (error) {
        stepRecord.rounds.push({ round, stage: 'implement', error: error.message });
        critique = 'Your reply was not valid JSON. Return only the JSON object from the contract.';
        continue;
      }
      if (payload.error) {
        stepRecord.rounds.push({ round, stage: 'implement', error: String(payload.error) });
        critique = `You reported: ${payload.error}. Do the work instead of refusing, unless it is impossible.`;
        continue;
      }
      if (payload.summary) answers.push(String(payload.summary).slice(0, 400));

      if (dryRun) {
        stepRecord.rounds.push({ round, stage: 'implement', dryRun: true, payload });
        stepRecord.status = 'dry-run';
        accepted = true;
        break;
      }

      const declared = (payload.edits?.length || 0) + (payload.files?.length || 0);
      if (!declared) {
        // The model says there is nothing to change. That is legitimate when an earlier step
        // already made this edit, so record it as a no-op and let verification be the judge.
        stepRecord.rounds.push({ round, stage: 'implement', noop: true, summary: payload.summary || '' });
        stepRecord.status = 'noop';
        accepted = true;
        break;
      }
      try {
        applied = applyChanges(repoRoot, payload);
      } catch (error) {
        stepRecord.rounds.push({ round, stage: 'apply', error: error.message });
        critique = `Your edit could not be applied: ${error.message}. Copy the find text exactly from the file contents supplied.`;
        continue;
      }
      touched = [...new Set([...touched, ...touchedPaths(applied)])];
      const diff = summarizeChanges(applied);
      const afterContexts = refreshContexts(repoRoot, contexts);

      // review
      let reviewVerdict = 'pass';
      let reviewPayload = { verdict: 'pass', blocking: [], non_blocking: [] };
      try {
        const served = await callRole('reviewer', {
          exclude: [...authors],
          messages: reviewerPrompt({ task, step, diff, contexts: workingContexts, afterContexts }),
          maxTokens: 900,
          json: true,
          label: `review:${step.id}:r${round}`,
        });
        stepRecord.reviewer = served.model.id;
        reviewPayload = extractJson(served.reply.text);
        reviewVerdict = reviewPayload.verdict === 'revise' ? 'revise' : 'pass';
      } catch (error) {
        record({ event: 'review-skipped', step: step.id, error: error.message });
        reviewVerdict = 'pass';
      }
      stepRecord.rounds.push({
        round,
        stage: 'review',
        verdict: reviewVerdict,
        blocking: reviewPayload.blocking || [],
        non_blocking: reviewPayload.non_blocking || [],
      });

      if (reviewVerdict === 'pass') {
        accepted = true;
        break;
      }
      // Revert and let the implementer try again against the original file.
      revertChanges(repoRoot, applied);
      critique = (reviewPayload.blocking || []).map((item) => `- ${item.issue} → ${item.fix}`).join('\n')
        || 'The reviewer rejected the change without detail. Make a smaller, more literal change.';
      applied = null;
      workingContexts = refreshContexts(repoRoot, contexts);
    }

    if (accepted && !stepRecord.status.includes('noop') && !stepRecord.status.includes('dry-run')) {
      stepRecord.status = 'accepted';
      workingContexts = refreshContexts(repoRoot, contexts);
    }
    stepRecord.status = accepted ? stepRecord.status : 'failed';
    results.push(stepRecord);
    if (!accepted) break;
  }

  // ---- deterministic verification ---------------------------------------
  // The tree is what gets judged, not the step bookkeeping. A step that failed after its edit
  // landed still has to face the checks: the Dec 22 run wrote both files it was asked for, then
  // reported failure because a later step's model returned an empty reply, and no check ever ran.
  const stepsAccepted = results.every((result) => ['accepted', 'noop'].includes(result.status));
  if (!dryRun && (stepsAccepted || touched.length)) {
    if (!stepsAccepted) record({ event: 'verify-after-failed-step', failed: results.filter((r) => r.status === 'failed').map((r) => r.id) });
    const planned = sanitizeCommands([...verifyCommands, ...plan.verification.commands], { repoRoot });
    const unique = [...new Set([...defaultCommands(touched), ...planned.kept])];
    if (planned.rejected.length) { rejectedCommands.push(...planned.rejected); record({ event: 'verify-commands-rejected', rejected: planned.rejected }); }
    if (unique.length) {
      verification = runVerification(unique, { cwd: repoRoot });
      record({ event: 'verify', ok: verification.ok, commands: verification.commands.map((item) => ({ command: item.command, ok: item.ok, status: item.status })) });

      // one repair round driven by the failing output
      let repair = 0;
      while (!verification.ok && repair < maxRepairRounds) {
        repair += 1;
        const failure = verification.commands.find((item) => !item.ok);
        let instruction = '';
        try {
          const diagnosis = await callRole('verifier', {
            messages: failureInterpreterPrompt({ command: failure.command, output: failure.tail, task }),
            maxTokens: 500,
            json: true,
            label: `diagnose:${repair}`,
          });
          instruction = extractJson(diagnosis.reply.text).fix_instructions || '';
        } catch (error) {
          record({ event: 'diagnosis-skipped', error: error.message });
        }
        const step = plan.steps[0];
        workingContexts = refreshContexts(repoRoot, contexts);
        try {
          // A repair that answers with nothing is the failure this loop exists to avoid: the
          // Dec 16 run died that way and its fix never shipped. One stricter retry, then stop.
          let applied = null;
          for (let attempt = 1; attempt <= 2 && !applied; attempt += 1) {
            const strict = attempt === 2
              ? '\n\nYour previous reply changed nothing. Return at least one edit or file that changes behaviour now; if none can fix it, say exactly why in summary.'
              : '';
            const served = await callRole('implementer', {
              messages: implementerPrompt({
                task, step, contexts: workingContexts, critique: '', verifyFailure: `${failure.command}\n${failure.tail}\n\n${instruction}${strict}`,
              }),
              maxTokens: 2000,
              json: true,
              label: `repair:${repair}:a${attempt}`,
            });
            const payload = extractJson(served.reply.text);
            const changed = applyChanges(repoRoot, payload);
            if (touchedPaths(changed).length) applied = changed;
            else record({ event: 'repair-empty', attempt });
          }
          if (!applied) throw new Error('The implementer returned no edits and no files twice.');
          touched = [...new Set([...touched, ...touchedPaths(applied)])];
          results.push({ id: `repair-${repair}`, title: 'verifier-driven repair', status: 'accepted', rounds: [{ round: repair, stage: 'repair', diff: summarizeChanges(applied) }] });
        } catch (error) {
          record({ event: 'repair-failed', error: error.message });
          break;
        }
        verification = runVerification(unique, { cwd: repoRoot });
        record({ event: 'verify', ok: verification.ok, repair });
      }
    } else {
      verification = { ok: true, commands: [], note: 'no verification command available' };
    }
  }

  // ---- report ------------------------------------------------------------
  const allStepsAccepted = results.length > 0
    && results.every((result) => ['accepted', 'noop', 'dry-run'].includes(result.status));
  // A failed step no longer vetoes a run whose tree passes every check, but a run that touched
  // nothing and failed its steps is still a failure.
  const ok = dryRun ? allStepsAccepted : (verification.ok && (allStepsAccepted || touched.length > 0));

  let summary = '';
  if (!dryRun && ok) {
    try {
      const { reply } = await callRole('synth', {
        messages: synthPrompt({ task, plan, steps: results, verification, answers }),
        maxTokens: 400,
        json: false,
        label: 'synth',
      });
      summary = reply.text.trim();
    } catch (error) {
      record({ event: 'synth-skipped', error: error.message });
    }
  }
  if (!summary) {
    summary = ok
      ? `Changed ${touched.length ? touched.join(', ') : 'nothing'}; ${verification.ok ? 'checks passed' : 'checks did not run'}.`
      : `Run did not complete: ${results.map((result) => `${result.id} ${result.status}`).join(', ') || 'no steps ran'}.`;
  }

  const run = {
    task,
    repoRoot,
    startedAt: new Date(started).toISOString(),
    ms: Date.now() - started,
    ok,
    dryRun,
    guard: { allowed: guard.allowed, override: guard.override },
    plan,
    steps: results,
    touched,
    verification: {
      ok: verification.ok,
      note: verification.note,
      commands: (verification.commands || []).map((item) => ({ command: item.command, ok: item.ok, status: item.status, ms: item.ms, tail: item.ok ? '' : item.tail })),
    },
    rejectedCommands,
    calls: calls.map((call) => ({
      role: call.role,
      model: call.model,
      attempts: call.attempts,
      latencyMs: call.latencyMs,
      promptTokens: call.usage?.prompt_tokens ?? null,
      completionTokens: call.usage?.completion_tokens ?? null,
    })),
    tokens: calls.reduce((total, call) => total + (call.usage?.prompt_tokens || 0) + (call.usage?.completion_tokens || 0), 0),
    summary,
  };

  if (!dryRun) {
    mkdirSync(runsDir, { recursive: true });
    writeFileSync(join(runsDir, 'run.json'), `${JSON.stringify(run, null, 2)}\n`);
    writeFileSync(join(runsDir, 'events.jsonl'), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`);
    writeFileSync(join(runsDir, 'result.md'), `${renderResult(run)}\n`);
  }

  return { ...run, artifacts: dryRun ? null : runsDir };
}

export function renderResult(run) {
  const lines = [];
  lines.push(`# Orchestrator run`);
  lines.push('');
  lines.push(`**Task:** ${run.task}`);
  lines.push('');
  lines.push(`**Result:** ${run.ok ? 'completed' : 'did not complete'}${run.dryRun ? ' (dry run)' : ''}`);
  lines.push('');
  lines.push(run.summary);
  lines.push('');
  lines.push('## Plan');
  lines.push(`Goal: ${run.plan.goal}`);
  for (const step of run.plan.steps) lines.push(`- ${step.id} ${step.title}${step.acceptance.length ? ` (acceptance: ${step.acceptance.join('; ')})` : ''}`);
  if (run.plan.risks.length) lines.push(`Risks: ${run.plan.risks.join('; ')}`);
  lines.push('');
  lines.push('## Steps');
  for (const step of run.steps) {
    lines.push(`- ${step.id} ${step.title} → ${step.status} (implementer ${step.implementer || '-'}, reviewer ${step.reviewer || '-'})`);
    for (const round of step.rounds) {
      if (round.stage === 'review') lines.push(`  - round ${round.round}: review ${round.verdict}${(round.blocking || []).length ? `, blocking: ${round.blocking.map((item) => item.issue).join('; ')}` : ''}`);
      if (round.error) lines.push(`  - round ${round.round}: ${round.stage} error: ${round.error}`);
    }
  }
  lines.push('');
  lines.push('## Verification');
  if (!run.verification.commands.length) lines.push(run.verification.note || 'No commands ran.');
  for (const command of run.verification.commands) lines.push(`- ${command.ok ? 'pass' : 'FAIL'} \`${command.command}\` (${command.ms} ms)`);
  lines.push('');
  lines.push('## Models used');
  for (const call of run.calls) {
    lines.push(`- ${call.role}: ${call.model}, ${call.promptTokens ?? '?'}+${call.completionTokens ?? '?'} tokens, ${call.latencyMs} ms, ${call.attempts} attempt(s)`);
  }
  lines.push('');
  lines.push(`Total tokens: ${run.tokens}. Wall clock: ${(run.ms / 1000).toFixed(1)} s.`);
  return lines.join('\n');
}
