-- The portfolio brief asks for sign-offs, and the logbook records discussions alongside procedures.
-- get_my_portfolio() returned neither, so a trainee's Portfolio could not show how much of their work
-- a mentor had actually verified.
--
-- This replaces the function with the same shape and access rules and adds two fields per specialty:
--   discussions  entries in the logbook's discussions list, counted the same way as procedures
--   signoffs     entries whose MOST RECENT review is VERIFIED, so a later NEEDS_REVISION takes the
--                sign-off away again; one entry counts once however many times it was reviewed
--
-- Read-only and owner-scoped as before: SECURITY DEFINER, empty search_path, auth.uid() only, no
-- arguments, revoke from public and anon, grant to authenticated. No table, column, grant or policy
-- changes. The portal tolerates the fields being absent, so nothing breaks before this is applied.
--
-- Rollback: re-run 20261227090000_portfolio_roadmap_done_counts_done.sql (or 20261209090000 if that
-- one was never applied).

create or replace function public.get_my_portfolio()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return (
    with mine as (
      select s.slug, s.name_en, s.name_ar, te.status, li.id as instance_id
      from public.training_enrollments te
      join public.specialties s on s.id = te.specialty_id
      left join public.logbook_instances li on li.enrollment_id = te.id
      where te.trainee_profile_id = v_uid
    ), agg as (
      select m.slug, m.name_en, m.name_ar, m.status, m.instance_id,
        coalesce(jsonb_array_length(coalesce(h.state->'sessions','[]'::jsonb)),0) as sessions,
        coalesce(jsonb_array_length(coalesce(h.state->'cases','[]'::jsonb)),0) as cases,
        coalesce(jsonb_array_length(coalesce(h.state->'procedures','[]'::jsonb)),0) as procedures,
        coalesce(jsonb_array_length(coalesce(h.state->'discussions','[]'::jsonb)),0) as discussions,
        coalesce(jsonb_array_length(coalesce(h.state->'emergency','[]'::jsonb)),0) as emergency,
        coalesce((
          select count(*) from jsonb_each(coalesce(h.state->'roadmap','{}'::jsonb)) e
          where e.value = '"done"'::jsonb or e.value = 'true'::jsonb
        ),0) as roadmap_done,
        coalesce((select count(*) from jsonb_each(coalesce(h.state->'roadmap','{}'::jsonb))),0) as roadmap_total,
        coalesce((
          select count(*)
          from public.logbook_entries le
          where le.instance_id = m.instance_id
            and (
              select r.decision
              from public.entry_reviews r
              where r.entry_id = le.id
              order by r.reviewed_at desc, r.created_at desc
              limit 1
            ) = 'VERIFIED'
        ),0) as signoffs,
        h.updated_at as last_activity,
        (h.state is not null) as has_entries
      from mine m
      left join public.logbook_html_states h on h.instance_id = m.instance_id
    )
    select jsonb_build_object(
      'totals', jsonb_build_object(
        'specialties', (select count(*) from agg),
        'sessions', coalesce((select sum(sessions) from agg),0),
        'cases', coalesce((select sum(cases) from agg),0),
        'procedures', coalesce((select sum(procedures) from agg),0),
        'discussions', coalesce((select sum(discussions) from agg),0),
        'emergency', coalesce((select sum(emergency) from agg),0),
        'signoffs', coalesce((select sum(signoffs) from agg),0)
      ),
      'specialties', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name_en', name_en, 'name_ar', name_ar, 'status', status,
        'sessions', sessions, 'cases', cases, 'procedures', procedures,
        'discussions', discussions, 'emergency', emergency, 'signoffs', signoffs,
        'roadmap_done', roadmap_done, 'roadmap_total', roadmap_total,
        'last_activity', last_activity, 'has_entries', has_entries
      ) order by name_en) from agg), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function public.get_my_portfolio() from public, anon;
grant execute on function public.get_my_portfolio() to authenticated;
