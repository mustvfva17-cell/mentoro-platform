# Mentoro orchestrator

One task in, one reviewed and verified result out. Four model roles, each with its own job, on
free models only.

```
task ──▶ planner ──▶ plan (1-4 steps, each with acceptance checks)
                        │
                        ▼
                  implementer ──▶ edits applied to the repo
                        │
                        ▼
                   reviewer ──▶ pass | revise (revise reverts and re-implements, max 2 rounds)
                        │
                        ▼
                   verifier ──▶ node --check on every changed file, then the real commands
                        │            (a failing check goes back to the implementer once)
                        ▼
                 synthesizer ──▶ the short report a human reads
```

Every run writes its plan, every model call, every edit, the check output and the report to
`.agents/orchestrator/runs/<timestamp>/` (`run.json`, `events.jsonl`, `result.md`). Nothing about
a run has to be taken on trust.

## Run it

```bash
node .agents/orchestrator/orchestrate.mjs \
  --task "what you want done, in plain words" \
  --context src/portal/main.js:1258-1272 \
  --context src/portal/main.js:3186-3194 \
  --verify "npm run check:contracts"
```

| Option | Meaning |
| --- | --- |
| `--task <text>` | The job. Required. |
| `--context <path[:a-b]>` | File or line range the models are allowed to see. Repeatable. |
| `--verify <command>` | Extra check run from the repo root. Repeatable. |
| `--rounds <n>` | Max implement/review rounds per step (default 2). |
| `--repairs <n>` | Max verifier-driven repair rounds (default 1). |
| `--models` | Model inventory: which entries answer today, which roles each can take. |
| `--keys` | Key resolution: per provider, whether a key was found and every path searched. |
| `--dry-run` | Canned replies, no network, no edits. Proves the wiring. |
| `--json` | Machine-readable run record. |
| `--max-calls`, `--max-tokens` | Hard caps (default 40 calls, 200k tokens). |
| `--allow-clinical` | Skip the clinical-content guard. Logged. Avoid. |

Exit code 0 means the run completed and every check passed.

## Models and roles

Defined in `lib/catalog.mjs`, checked live with `--models`:

| Role | Model order | Why |
| --- | --- | --- |
| planner | `gemini-3.5-flash-lite` → `gemini-4-hydrogen` → `openai/gpt-oss-120b` → `qwen/qwen3.8-27b` | Gemini splits the work into fewer, tighter steps and writes checks that can actually fail |
| implementer | `qwen/qwen3.8-27b` → `openai/gpt-oss-20b` | most reliable at the exact-text edit contract, and Groq's token budget is the bigger one |
| reviewer | `gemini-3.5-flash-lite` → `gemini-4-hydrogen` → `openai/gpt-oss-120b` → `qwen/qwen3.8-27b` → `gpt-oss-safeguard-20b` | never the model that wrote the change |
| verifier (diagnosis) | `qwen/qwen3.8-27b` → `openai/gpt-oss-20b` | explains a failing check to the implementer |
| synthesizer | `gemini-3.5-flash-lite` → `openai/gpt-oss-120b` | the report |

The reviewer is chosen with the implementer's model excluded, so a run always has at least two
different models looking at the change. If a model runs out of quota or is at capacity, the next
candidate for that role takes over and the failed model is not asked again for the rest of the run.

## Free-tier reality

- Gemini free tier, on the owner's project, measured in AI Studio on 2026-12-08:
  `gemini-3.5-flash-lite` 15 RPM / 250K TPM / 500 RPD, `gemini-4-hydrogen` 5 RPM / 250K TPM /
  20 RPD, and every other text model 0 on this tier (`gemini-4-neon`, `gemini-3.8-flash` and the
  rest answer 429). The 250K TPM ceiling is the roomiest free budget we have, which is why the
  planner and reviewer live there.
- Groq's free tier allows roughly 1000 requests and 8000 tokens a minute **per model**, so a run
  spreads work across models and waits for the reset the response headers report. 429s are
  retried with that reset, up to five attempts. An exhausted daily quota or a 503 is not retried:
  the role moves to its next model.
- `openai/gpt-oss-*` models spend tokens on reasoning before they answer. They are never asked
  for strict JSON mode (it fails with `json_validate_failed`); JSON is extracted from the reply
  instead.
- A typical two-step code run costs 10-13k tokens and 60-90 seconds.

## Keys

Resolved in this order, and never printed, logged or committed:

1. `GEMINI_API_KEY`, `GROQ_API_KEY` (or `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`)
2. the file in `GROQ_API_KEY_FILE`
3. a vault copy in `~/.vault/<slug>/password`

The vault copy only exists after the user allows sandbox use for that item, and it lands in the
**workspace box's** home (`/home/sandbox/.vault/<slug>/password`) even though `tools vault
write-file` itself is a tools command. Check it from the box that runs this script, or run
`node .agents/orchestrator/orchestrate.mjs --keys`, which prints every path it searched:

```bash
tools vault write-file --name "Groq API key muse-fcc-2" --key password --return-channel whatsapp
tools vault write-file --name "Gemini API key (AI Studio, mentoro-orchestrator)" --key password --return-channel whatsapp
```

The Gemini key is a free-tier key created in AI Studio on the owner's account, named
`mentoro-orchestrator` so its usage can be seen and revoked on its own.

`nvidia` and `openrouter` adapters are wired and idle: drop a key in and the same pipeline runs on
them. No paid plan is used or needed.

## Safety rules the code enforces

- **Clinical content never reaches a free model.** `lib/guard.mjs` refuses a task that looks like
  patient information, dosing, diagnosis or treatment, in English or Arabic. Code work on medical
  features passes; clinical text does not. `--allow-clinical` exists and is logged.
- **Edits are exact.** An edit applies only when its `find` text appears exactly once; zero or
  several matches is a failure, not a guess. Paths cannot escape the repo.
- **A check that cannot fail is not a check.** Planned verification commands containing `||` or
  `;`, and `npm test` when `package.json` has no test script, are rejected and recorded.
- **Revert is real.** A rejected round restores every touched file to its state before the first
  change to it.
- **Budgets.** Call and token caps stop a runaway loop.

## Adding a model or a provider

Add an entry to `lib/catalog.mjs` with `id`, `provider`, `roles` and `strength`. If it is a new
provider, add it to `PROVIDERS` in `lib/providers.mjs` (base URL, env var, vault prefix). Then run
`--models` to confirm it answers and `npm run check:orchestrator` to confirm the wiring.

## Self-check

```bash
npm run check:orchestrator
```

Offline, no network, no writes outside a temp directory. CI runs it as part of
`npm run check:contracts`: catalog roles, reviewer independence, the clinical guard, the edit
engine's apply/revert rules, JSON extraction and a full offline pipeline pass.
