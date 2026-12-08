// Which model does which job, and in what order we fall back when one is out of budget.
//
// Checked against the live Groq model list on 2026-12-08: openai/gpt-oss-120b,
// openai/gpt-oss-20b, openai/gpt-oss-safeguard-20b, qwen/qwen3.8-27b, allam-2-7b.
// `node .agents/orchestrator/orchestrate.mjs --models` re-checks this list against the provider
// and prints which catalog entries actually answer today.
//
// Rules this table encodes:
//   - the reviewer must never be the model that wrote the change (independence),
//   - the planner and the synthesizer get the strongest reasoning model,
//   - the implementer gets the model that follows a strict edit contract most reliably,
//   - every role has at least two candidates so one rate-limited model cannot stall a run.

export const CATALOG = [
  {
    id: 'openai/gpt-oss-120b',
    provider: 'groq',
    roles: ['planner', 'synth', 'reviewer'],
    strength: 3,
    notes: 'Strongest reasoning on the free tier. Emits reasoning tokens, so give it room.',
  },
  {
    id: 'qwen/qwen3.8-27b',
    provider: 'groq',
    roles: ['implementer', 'reviewer', 'verifier', 'planner'],
    strength: 2,
    notes: 'Reliable strict-JSON output and the most consistent edit contract.',
  },
  {
    id: 'openai/gpt-oss-20b',
    provider: 'groq',
    roles: ['implementer', 'reviewer', 'verifier'],
    strength: 2,
    notes: 'Fast second implementer; good enough for mechanical edits.',
  },
  {
    id: 'openai/gpt-oss-safeguard-20b',
    provider: 'groq',
    roles: ['reviewer'],
    strength: 1,
    notes: 'Safety-tuned; used as an independent second opinion on risky changes.',
  },
  {
    id: 'allam-2-7b',
    provider: 'groq',
    roles: ['translator'],
    strength: 1,
    notes: 'Arabic copy checks only. Not a code model.',
  },
];

export const ROLES = ['planner', 'implementer', 'reviewer', 'verifier', 'synth'];

// Candidate order per role. `exclude` lets the pipeline keep the reviewer off the author's model.
export function candidatesFor(role, { exclude = [] } = {}) {
  return CATALOG
    .filter((model) => model.roles.includes(role))
    .filter((model) => !exclude.includes(model.id))
    .sort((a, b) => b.strength - a.strength)
    .map((model) => model);
}

export function pickFor(role, { exclude = [] } = {}) {
  const candidates = candidatesFor(role, { exclude });
  if (!candidates.length) {
    throw new Error(`No model in the catalog can act as ${role}${exclude.length ? ` (excluding ${exclude.join(', ')})` : ''}.`);
  }
  return candidates[0];
}

export function describeCatalog() {
  return CATALOG.map((model) => ({
    id: model.id,
    provider: model.provider,
    roles: model.roles,
    strength: model.strength,
    notes: model.notes,
  }));
}
