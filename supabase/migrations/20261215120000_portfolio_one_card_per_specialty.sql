-- A trainee can hold more than one enrollment in the same specialty over time, and a cancelled
-- one still sits in the table. The portfolio listed each enrollment as its own card and summed a
-- cancelled enrollment's entries into the totals, so the same specialty appeared twice and the
-- numbers were not what the trainee had actually trained.
--
-- One card per specialty, counting only the enrollments that represent real training
-- (ACTIVE or CONFIRMED). A specialty whose enrollments are all cancelled or completed away
-- disappears from the list, which is the honest answer: there is no current training there.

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
        and te.status in ('ACTIVE', 'CONFIRMED')
    ), agg as (
      select
        m.slug,
        min(m.name_en) as name_en,
        min(m.name_ar) as name_ar,
        max(m.status) as status,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'sessions','[]'::jsonb))),0) as sessions,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'cases','[]'::jsonb))),0) as cases,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'procedures','[]'::jsonb))),0) as procedures,
        coalesce(sum(jsonb_array_length(coalesce(h.state->'emergency','[]'::jsonb))),0) as emergency,
        coalesce(sum((select count(*) from jsonb_each(coalesce(h.state->'roadmap','{}'::jsonb)) e where e.value = 'true'::jsonb)),0) as roadmap_done,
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
