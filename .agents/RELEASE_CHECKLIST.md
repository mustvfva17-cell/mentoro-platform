# Release checklist: schema before frontend

Written after the 2026-12-08 outage. Merging #131 auto-deployed a frontend that called
`my_admin_permissions()` before that function existed in `mentoro-prod`. CI was green, the Pages
preview passed, and the admin controls still disappeared for the owner. Neither CI nor a preview
proves that production schema matches the frontend you just merged.

This file sits next to `ORCHESTRATION.md` on purpose: the orchestrator proves the change is correct,
not that production can serve it. Run this checklist before any merge that auto-deploys from `main`
to Cloudflare Pages.

## 1. List what the new frontend calls

From the diff, write down every database surface the changed code touches:

- `.rpc('name')` calls, with their argument names
- `.from('table')` reads and writes, with the columns used in `select`, `insert`, `update`, filters
  and `order`
- any storage bucket or object path
- any `functions/` endpoint the client now calls

Keep this list in the PR body. It is the contract you are about to check.

## 2. Prove each item exists in `mentoro-prod`

Query production, do not assume. The Supabase SQL editor on project `lyrptruumedvrqaufmbu` answers
these:

```sql
-- functions, with their argument types
select p.proname, pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public','app_private')
  and p.proname in ('my_admin_permissions' /*, ... */)
order by 1;

-- columns for each table the frontend reads or writes
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in ('profiles' /*, ... */)
order by table_name, ordinal_position;

-- policies on any table the change depends on
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename in ('profiles' /*, ... */);
```

A missing function, column, policy or bucket means the merge is not ready. Nothing about a green
CI run changes that.

## 3. Ship the schema first, or keep the new path off

If anything is missing, choose one and say which in the PR:

- **Backward compatible schema first.** Add the column or function in a migration that the current
  frontend can ignore, apply it to production, then merge the frontend. Adding is safe; renaming or
  dropping is not.
- **Disable the new path** behind a flag or a guarded call that tolerates the function being absent,
  merge, apply the migration, then turn the path on in a second change.

Never merge a frontend that hard-depends on schema production does not have yet, even when the
migration is in the same PR: the Pages deploy and the migration do not land together, and Pages
usually wins the race.

## 4. Smoke-test after the deploy

Open the deployed site and use the flows the change touches, signed in as the right role:

- **Admin**: sign in as the owner, open every admin screen the change touched, confirm the controls
  render and one real action succeeds.
- **Applicant**: sign out, submit the public form, confirm the confirmation screen and the status
  page.
- **Trainee**: sign in as the R&D test trainee (vault entry "Mentoro R&D test trainee"), open the
  logbook, save one entry, confirm it reaches "Saved to secure cloud logbook".

A 200 from the site is not a smoke test. If a screen is behind a role you cannot sign in as, say so
in the digest instead of calling the release verified.

## 5. If it breaks anyway

Roll back the frontend by reverting the merge commit on `main` (Pages redeploys from `main`), not by
changing the database. Schema changes stay; they are additive and harmless on their own. Then write
what happened into `docs/RND_BACKLOG.md` so the next pass inherits the lesson.
