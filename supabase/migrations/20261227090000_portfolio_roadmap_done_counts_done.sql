-- The portfolio's roadmap progress was always zero.
--
-- get_my_portfolio counted an item as done only when the stored value was the JSON boolean
-- true, but the logbook writes the string "done" (which is what app_private.get_my_logbook_summary
-- has always counted). The trainee's Portfolio therefore read "0 of 0" while the logbook and Home
-- read "7 of 117" from the same state, and the card looked broken.
--
-- This replaces the function with the same shape, the same access rules and the same rows: open
-- enrollments only (ACTIVE, CONFIRMED), one row per specialty. Only the done test changes, so an
-- item written either as "done" or as a boolean true counts. roadmap_total is unchanged: it is the
-- size of the trainee's own roadmap map, and the portal shows the curriculum total from the
-- catalogue next to it. No table, column, grant or policy changes.
--
-- Applied to mentoro-prod on 2027-01-02. The test trainee's Portfolio went from roadmap_done 0 to
-- 7 against the same roadmap_total of 10, with the row count and the other totals unchanged.
--
-- Rollback: re-run 20261209090000_add_cross_specialty_portfolio.sql.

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
      where te.trainee_profile_id = v_uid and te.status in ('ACTIVE', 'CONFIRMED')
    ), agg as (
      select m.slug, min(m.name_en) as name_en, min(m.name_ar) as name_ar, max(m.status) as status,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'sessions','[]'::jsonb))),0) as sessions,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'cases','[]'::jsonb))),0) as cases,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'procedures','[]'::jsonb))),0) as procedures,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'emergency','[]'::jsonb))),0) as emergency,
        coalesce(sum((select count(*) from jsonb_each(coalesce(h.state->'roadmap','{}'::jsonb)) e
          where e.value = '"done"'::jsonb or e.value = 'true'::jsonb)),0) as roadmap_done,
        coalesce(sum((select count(*) from jsonb_each(coalesce(h.state->'roadmap','{}'::jsonb)))),0) as roadmap_total,
        max(h.updated_at) as last_activity,
        bool_or(h.state is not null) as has_entries
      from mine m
      left join public.logbook_html_states h on h.instance_id = m.instance_id
      group by m.slug
    )
    select jsonb_build_object(
      'totals', jsonb_build_object(
        'specialties', (select count(*) from agg),
        'sessions', coalesce((select sum(sessions) from agg),0),
        'cases', coalesce((select sum(cases) from agg),0),
        'procedures', coalesce((select sum(procedures) from agg),0),
        'emergency', coalesce((select sum(emergency) from agg),0)
      ),
      'specialties', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name_en', name_en, 'name_ar', name_ar, 'status', status,
        'sessions', sessions, 'cases', cases, 'procedures', procedures, 'emergency', emergency,
        'roadmap_done', roadmap_done, 'roadmap_total', roadmap_total,
        'last_activity', last_activity, 'has_entries', has_entries
      ) order by name_en) from agg), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function public.get_my_portfolio() from public, anon;
grant execute on function public.get_my_portfolio() to authenticated;
