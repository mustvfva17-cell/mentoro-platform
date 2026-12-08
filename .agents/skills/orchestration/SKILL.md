---
name: orchestration
description: How to run work on this repo through the multi-model orchestrator (planner, implementer, reviewer, verifier) instead of a single model. Use for any non-trivial fix, feature or content change, and for every daily R&D pass, before opening a PR.
---

# Orchestration

`.agents/ORCHESTRATION.md` is the rule; `.agents/orchestrator/README.md` is the manual. This
skill is the short version an agent loads before touching the repo.

## Before you start

```bash
node .agents/orchestrator/orchestrate.mjs --models
```

- `groq ready` means a key resolved. `no key` means the vault item needs sandbox use allowed once.
- Every role must have at least two candidates. If a role lists one model, stop and fix the
  catalog before relying on the run.

## Shape of a run

```bash
node .agents/orchestrator/orchestrate.mjs \
  --task "<the change, in plain words, with the acceptance you expect>" \
  --context <path>:<from>-<to> \
  --verify "npm run check:contracts" \
  --json
```

- Pass the smallest context that contains the code to change. Models cannot see the repo beyond
  what you pass, and a padded context burns the free token budget.
- Name the acceptance in the task text ("the greeting must fall back to the doctor label"). The
  planner turns it into per-step checks.
- For code, always include `--verify "npm run check:contracts"`. Add `npm run build` when a
  logbook, `vercel.json` or `public/` asset changed.

## Reading the result

- `ok: true` and `verification.ok: true`: the change is in the working tree and the checks passed.
- `steps[].status`: `accepted`, `noop` (already done by an earlier step) or `failed`.
- `steps[].rounds[]`: what the reviewer blocked. A `revise` round reverts the change, so a failed
  run leaves the tree as it found it.
- `verification.commands[]`: what actually ran, with exit status and duration.
- `rejectedCommands[]`: planned checks the pipeline refused to run because they could not fail.

## Rules that are not negotiable

- Clinical content never goes to a free model. The guard refuses it; do not bypass it.
- Do not weaken a test or a guard to make a run pass. `scripts/check-orchestrator.mjs` and the
  contract suite are the floor.
- The pipeline does not commit, push, open a PR or merge. You do that, after reading the diff.
- The reviewer must not be the model that wrote the change. Keep the catalog able to guarantee it.
