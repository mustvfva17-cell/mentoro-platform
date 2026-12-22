// Role prompts. Each model is told one job and one output shape, nothing else.
//
// These are kept short on purpose: the free tier gives 8000 tokens a minute per model, and a
// padded prompt spends that budget on politeness instead of work.

export const OUTPUT_RULES = [
  'Reply with one JSON object and nothing else. No prose before or after it.',
  'Use exactly the keys the contract lists. Never invent extra keys.',
  'If you cannot do the job, return {"error":"<one sentence>"} instead of guessing.',
].join(' ');

export function plannerPrompt({ task, mode, repoNotes, contexts }) {
  const context = contexts.length
    ? `\n\nFile contents you were given (paths are repo-relative; these excerpts are all the code you can see):\n${contexts.map((item) => `### ${item.path}${item.start ? ` lines ${item.start}-${item.end} of ${item.total}` : ''}\n\`\`\`\n${item.text.slice(0, 2000)}\n\`\`\``).join('\n\n')}`
    : '';
  return [
    {
      role: 'system',
      content: [
        'You are the planner in a small multi-model engineering pipeline for the Mentoro repository.',
        'Your job: turn one task into the smallest plan that can be executed and checked. You do not write code.',
        'Split only where a separate step genuinely helps. One clear change is one step; never invent steps to look thorough.',
        'Every step needs an acceptance check that a script could confirm (a command, a file state, a string that must or must not exist).',
        'Keep instructions concrete and short. The implementer cannot see the repo beyond the file contents you were given, so never name a symbol, variable or function that does not appear in them.',
        OUTPUT_RULES,
        'Output contract: {"goal":string,"mode":"code"|"answer","steps":[{"id":string,"role":"implementer","title":string,"instruction":string,"acceptance":[string]}],"verification":{"commands":[string],"notes":string},"risks":[string]}',
        'Rules for the contract: 1 to 4 steps, ids "s1","s2"…; verification.commands are shell commands run from the repo root, use [] when none apply; risks lists what could go wrong in one short line each.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: `Task: ${task}\nMode: ${mode}${repoNotes ? `\nRepo notes: ${repoNotes}` : ''}${context}`,
    },
  ];
}

export function implementerPrompt({ task, step, contexts, critique, verifyFailure }) {
  const contextBlock = contexts.length
    ? contexts.map((item) => `### ${item.path}${item.start ? ` (lines ${item.start}-${item.end} of ${item.total})` : ''}\n\`\`\`\n${item.text}\n\`\`\``).join('\n\n')
    : '(no file contents supplied; work from the instruction only)';
  const sections = [
    {
      role: 'system',
      content: [
        'You are the implementer in a small multi-model engineering pipeline for the Mentoro repository (plain HTML/CSS/JS, Node 22, no build step for the portal).',
        'Your job: make the smallest correct change that satisfies the step. Do not refactor around it, do not reformat untouched lines, do not add dependencies.',
        'You edit existing files with exact-text replacements: "find" must be text that appears exactly once in the file, copied character for character from the context, including indentation.',
        'You create or fully rewrite only new or small files with "files".',
        OUTPUT_RULES,
        'Output contract: {"summary":string,"edits":[{"path":string,"find":string,"replace":string}],"files":[{"path":string,"content":string}],"notes":string}',
        'Use "edits" for existing files and "files" only for new ones. Leave either array empty when unused. summary is one sentence a human can read in the final report.',
        'The repo enforces couplings you must respect: a logbook flow or CSS change is mirrored in the standalone copy under vercel-logbooks/<slug>/, and `npm run check:contracts` fails while the two copies differ. If your change touches public/logbooks/<slug>/, change the mirror too, or run `node scripts/sync-logbook-flow.mjs` and say so in notes.',
        'When the verifier failed, you must return at least one edit or file that changes behaviour. If you believe no code change can fix it, return a summary that says exactly why and what a human has to decide, and leave the arrays empty.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: [
        `Task: ${task}`,
        `Step ${step.id}: ${step.title}`,
        `Instruction: ${step.instruction}`,
        step.acceptance?.length ? `Acceptance: ${step.acceptance.join(' | ')}` : '',
        `\nFile contents:\n\n${contextBlock}`,
        critique ? `\nThe reviewer rejected the previous attempt. Fix these blocking issues:\n${critique}` : '',
        verifyFailure ? `\nThe verifier failed with this output. Fix the cause:\n${verifyFailure}` : '',
      ].filter(Boolean).join('\n'),
    },
  ];
  return sections;
}

export function reviewerPrompt({ task, step, diff, contexts, afterContexts = [] }) {
  const acceptance = step.acceptance?.length ? step.acceptance.join(' | ') : '(none given)';
  return [
    {
      role: 'system',
      content: [
        'You are the reviewer in a small multi-model engineering pipeline. You did not write this change and you are not here to praise it.',
        'Check the change against the step, the acceptance checks and the repo rules: smallest correct change, no unrelated edits, no weakened tests, no secrets, no patient data, no new dependency unless asked.',
        'Blocking means the change is wrong or unsafe to keep. Anything that is merely a preference goes in non_blocking.',
        'Only raise a blocking issue you can point at in the file contents or the change shown below. If you would want to see a symbol that is not shown, say so in non_blocking and still judge the change on what you can see. Never ask for an API, variable or helper that does not appear in the supplied code.',
        'If the change does what the instruction asks and leaves the rest alone, return "pass" even if you would have written it differently.',
        OUTPUT_RULES,
        'Output contract: {"verdict":"pass"|"revise","blocking":[{"issue":string,"fix":string}],"non_blocking":[string]}',
        'Return "pass" when the change is correct even if you would have written it differently.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: [
        `Task: ${task}`,
        `Step ${step.id}: ${step.title}`,
        `Instruction: ${step.instruction}`,
        `Acceptance: ${acceptance}`,
        contexts.length ? `\nFiles before the change:\n${contexts.map((item) => `### ${item.path}\n\`\`\`\n${item.text}\n\`\`\``).join('\n\n')}` : '',
        afterContexts.length ? `\nThe same regions after the change:\n${afterContexts.map((item) => `### ${item.path}\n\`\`\`\n${item.text}\n\`\`\``).join('\n\n')}` : '',
        `\nProposed change:\n${diff}`,
      ].filter(Boolean).join('\n'),
    },
  ];
}

export function synthPrompt({ task, plan, steps, verification, answers }) {
  return [
    {
      role: 'system',
      content: [
        'You are the synthesizer in a small multi-model engineering pipeline. You write the short report a busy owner reads.',
        'Say what changed and what proves it. No praise, no restating the task, no bullet lists longer than five items, no em dashes.',
        'If the run did not fully succeed, say so in the first sentence.',
        'Plain straight quotes only, no curly quotes. No em dashes.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: [
        `Task: ${task}`,
        `Plan goal: ${plan.goal || task}`,
        `Steps run: ${steps.map((step) => `${step.id} ${step.title} (${step.status})`).join('; ')}`,
        `Verification: ${verification.ok ? 'passed' : 'failed'} — ${verification.commands.map((item) => `${item.command} → ${item.ok ? 'ok' : `exit ${item.status}`}`).join(', ') || 'no commands'}`,
        answers.length ? `Implementer summaries:\n${answers.map((item) => `- ${item}`).join('\n')}` : '',
        'Write 3 to 6 sentences of plain text.',
      ].filter(Boolean).join('\n'),
    },
  ];
}

export function failureInterpreterPrompt({ command, output, task }) {
  return [
    {
      role: 'system',
      content: [
        'You diagnose a failing check in the Mentoro repository and hand the implementer a precise fix instruction.',
        'Be concrete: name the file, the line and the change. Do not restate the error text.',
        OUTPUT_RULES,
        'Output contract: {"cause":string,"fix_instructions":string}',
      ].join('\n'),
    },
    { role: 'user', content: `Task: ${task}\nFailing command: ${command}\nOutput:\n${output}` },
  ];
}
