# How work runs in this repo: the orchestrator is the default path

Standing instruction from the owner, 2026-12-08: every non-trivial piece of work on this repository
goes through the multi-model orchestrator in `.agents/orchestrator/`. He wants the result, not the
machinery, and he wants more than one model involved in getting there.

This file is the contract for any agent, human or Instinct task, working here. `README.md` in
`.agents/orchestrator/` owns how the pipeline works; this file owns when you must use it.

## The rule

1. **Route real work through the pipeline.** Bug fixes, features, refactors, content and copy
   changes, checks: plan, implement, review and verify through
   `node .agents/orchestrator/orchestrate.mjs`. A run leaves its own evidence in
   `.agents/orchestrator/runs/<timestamp>/`, so a later pass can see what was planned, what each
   model said and which checks ran.
2. **The daily R&D pass uses it.** Every daily research-and-development pass on this repo runs its
   repair and ship steps through the pipeline before it opens a PR. The pass still owns the parts
   the pipeline cannot do: reading `.agents/skills/`, walking the live site in a browser, taking
   screenshots, deciding what is safe to ship, and writing the pass into `docs/RND_BACKLOG.md`.
3. **Review and verification are not optional.** Do not call the implementer and skip the
   reviewer, and do not report a change as done on the strength of a model's summary. The run's
   `verification` block is the evidence; a red or missing check means the work is not done.
4. **Two models, always.** The reviewer is picked with the implementer's model excluded. If a
   change is ever made by a single model with no independent review, say so in the PR body.
5. **Never merge from inside a run.** The pipeline edits a working tree. Committing, pushing,
   opening the PR and merging stay with the agent running it, under the repo rules.

## When not to use it

- **Clinical content.** Patient information, dosing, diagnosis, treatment, exam material: never on
  a free model. The pipeline refuses it (`lib/guard.mjs`); do not work around that with
  `--allow-clinical`. Do that work with a model the owner has approved for it, or not at all.
- **A one-line typo or a copy tweak you can make and check yourself.** The pipeline costs a minute
  and 10k tokens; spend it where a second opinion changes the outcome.
- **Anything that needs the live site, the admin panel or a browser.** The pipeline cannot see a
  rendered page. It can write the change; you still verify it in a browser and attach screenshots.
- **Merging, deploying, or touching Vercel projects.** Out of scope for the pipeline, by rule.

## Running it from an Instinct task agent

### The two boxes, and why this trips people up

- `orchestrate.mjs` must run in the **workspace box**: the one with a network and a repo checkout.
  The tools box has no internet, so a model call from there cannot work.
- `tools vault write-file` is a **tools command**, so it runs in the tools box, but the file it
  writes lands in the **workspace box's** home at `/home/sandbox/.vault/<slug>/password`.
- So the path in the vault answer is real, and `ls /home/sandbox/.vault` from the tools box will
  still say "No such file or directory". That is not a failure. Check it from the workspace box,
  or just run `--keys`.

### The exact sequence

1. Clone and install in the workspace box:

   ```bash
   git clone --depth 1 -b feat/orchestration https://github.com/mustvfva17-cell/mentoro-platform.git
   cd mentoro-platform && npm ci
   ```

2. In the tools box, write each key to a file the workspace box can read:

   ```bash
   tools vault write-file --name "Gemini API key (AI Studio, mentoro-orchestrator)" --key password --return-channel whatsapp
   tools vault write-file --name "Groq API key muse-fcc-2" --key password --return-channel whatsapp
   ```

3. If either answers `sandbox_not_allowed` with an `approval_url`, nothing was written: send that
   URL to main, wait for the vault notice that the user allowed sandbox use, then run the same
   command again. The vault re-checks the item on every call, so the retry is safe.

4. A success answers `{"path":"/home/sandbox/.vault/<slug>/password", ...}`. Do not hardcode the
   slug: it is the item name lowercased, non-alphanumerics turned into `-`, plus a random suffix.
   The pipeline globs `/home/sandbox/.vault/<provider-prefix>-*/password`.

5. Confirm from the workspace box:

   ```bash
   node .agents/orchestrator/orchestrate.mjs --keys
   ```

   It prints, per provider, whether a key resolved, the vault directory it searched, and every
   matching file. `--models` then shows the model inventory.

6. Run the work:

   ```bash
   node .agents/orchestrator/orchestrate.mjs \
     --task "..." --context src/portal/main.js:1-40 --verify "npm run check:contracts"
   ```

7. If `--keys` says `NO KEY`, there are exactly two other supported routes, both in the same shell
   that runs the pipeline: export `GEMINI_API_KEY` / `GROQ_API_KEY`, or point `GEMINI_API_KEY_FILE`
   / `GROQ_API_KEY_FILE` at a file. Never copy a key into the repo, a commit, a message or a log.

## What a good run looks like

- The plan has 1 to 4 steps, each with an acceptance check a script could confirm.
- Every step ends `accepted` (or `noop` when an earlier step already made the change).
- `verification.ok` is true and lists the commands that ran, including `npm run check:contracts`
  for anything touching the portal.
- `result.md` reads like a person wrote it: what changed, what proves it, what is still open.

A run that ends `ok: false` is a useful result, not a failure to hide. Report what the reviewer
blocked and what the checks said.
