-- The governorate is required on a new application ------------------------------------------------
--
-- He asked for the place to be mandatory so demand can be mapped by governorate, ready for the
-- second batch rather than urgent. A request now carries its places in the same call and is refused
-- without at least one, so an application can never be created without a place.
--
-- Nothing is backfilled: every application already in the queue keeps exactly what it has, and no
-- guess is written into it. No column, policy or grant changes; the places column and its validation
-- trigger are the ones from 20261209200000.

create or replace function public.request_intake_application(
  p_specialty_slug text,
  p_note text,
  p_places text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_specialty public.specialties%rowtype;
  v_phone text;
  v_rank integer;
  v_status text;
  v_row public.intake_applications%rowtype;
  v_missing text[];
begin
  if v_uid is null then
    raise exception 'Sign in before applying' using errcode = 'MR001';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null then
    raise exception 'Finish your profile before applying' using errcode = 'MR003';
  end if;
  v_missing := app_private.trainee_profile_missing_fields(v_uid);
  if array_length(v_missing, 1) > 0 then
    raise exception 'Complete your profile before applying: %', array_to_string(v_missing, ', ') using errcode = 'MR011';
  end if;
  if v_profile.account_status <> 'VERIFIED' then
    raise exception 'Your account is still being reviewed' using errcode = 'MR012';
  end if;
  select * into v_specialty from public.specialties
   where slug = btrim(coalesce(p_specialty_slug, '')) and is_active;
  if v_specialty.id is null then
    raise exception 'That specialty is not open for applications' using errcode = 'MR007';
  end if;
  -- The one new rule: no place, no application.
  if p_places is null or cardinality(p_places) = 0 then
    raise exception 'Pick at least one governorate before applying' using errcode = 'MR015';
  end if;
  if exists (
    select 1 from public.intake_applications a
     where a.profile_id = v_uid and a.specialty_id = v_specialty.id
       and a.status in ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED')
  ) then
    raise exception 'You already have a live application for that specialty' using errcode = 'MR008';
  end if;
  select contact_phone into v_phone from public.trainee_profiles where profile_id = v_uid;
  select coalesce(max(a.rank_position), 0) + 1 into v_rank
    from public.intake_applications a where a.specialty_id = v_specialty.id;
  v_status := case when app_private.intake_has_free_seat(v_specialty.id) then 'UNDER_REVIEW' else 'WAITING' end;
  insert into public.intake_applications (
    profile_id, full_name, email, phone, specialty_id, note, status, rank_position, preferred_places
  ) values (
    v_uid,
    coalesce(nullif(btrim(v_profile.full_name), ''), v_profile.email),
    coalesce(v_profile.email, ''),
    nullif(btrim(coalesce(v_phone, '')), ''),
    v_specialty.id,
    nullif(btrim(coalesce(p_note, '')), ''),
    v_status,
    v_rank,
    p_places
  )
  returning * into v_row;
  return jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status,
    'rank_position', v_row.rank_position,
    'position', case when v_row.status = 'WAITING' then app_private.intake_waiting_position(v_row.id) else null end,
    'specialty_slug', v_specialty.slug,
    'specialty_ar', coalesce(v_specialty.name_ar, v_specialty.name_en),
    'specialty_en', v_specialty.name_en,
    'preferred_places', to_jsonb(v_row.preferred_places),
    'submitted_at', v_row.submitted_at
  );
exception when unique_violation then
  raise exception 'You already have a live application for that specialty' using errcode = 'MR008';
end;
$$;

-- The form the portal calls, now carrying the places.
create or replace function public.request_specialty_access(
  p_specialty_id uuid,
  p_note text,
  p_places text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
begin
  select slug into v_slug from public.specialties where id = p_specialty_id;
  if v_slug is null then
    raise exception 'That specialty does not exist' using errcode = 'MR007';
  end if;
  return public.request_intake_application(v_slug, p_note, p_places);
end;
$$;

-- The two-argument forms stay and refuse, so a client that has not been updated cannot create an
-- application without a place.
create or replace function public.request_intake_application(p_specialty_slug text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Pick at least one governorate before applying' using errcode = 'MR015';
end;
$$;

create or replace function public.request_specialty_access(p_specialty_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Pick at least one governorate before applying' using errcode = 'MR015';
end;
$$;

revoke all on function public.request_intake_application(text, text, text[]) from public, anon;
revoke all on function public.request_specialty_access(uuid, text, text[]) from public, anon;
grant execute on function public.request_intake_application(text, text, text[]) to authenticated;
grant execute on function public.request_specialty_access(uuid, text, text[]) to authenticated;
