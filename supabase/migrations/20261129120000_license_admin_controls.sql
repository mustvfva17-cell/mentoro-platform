-- Administrator license controls: recoverable key (optional, encrypted by the edge function), per-license device
-- limit of 1 to 10, key reissue, and a guarded user deletion. Every action writes to logbook_license_audit.
--
-- The encrypted key column stays NULL unless the mentoro-license function has LICENSE_KEY_ENC_SECRET set. Keys issued
-- before that are stored as a hash only and cannot be shown; reissue creates a new one.

alter table public.logbook_licenses
  add column if not exists key_ciphertext text null
    check (key_ciphertext is null or length(key_ciphertext) between 20 and 400);

alter table public.logbook_licenses drop constraint if exists logbook_licenses_device_limit_check;
alter table public.logbook_licenses
  add constraint logbook_licenses_device_limit_check check (device_limit between 1 and 10);

alter table public.logbook_license_audit drop constraint if exists logbook_license_audit_event_type_check;
alter table public.logbook_license_audit
  add constraint logbook_license_audit_event_type_check check (event_type in (
    'ISSUED','ACTIVATED','LICENSE_REVOKED','DEVICE_REVOKED','DEVICES_RESET',
    'KEY_VIEWED','KEY_REISSUED','DEVICE_LIMIT_CHANGED','USER_DELETED','USER_DELETE_BLOCKED'));

create or replace function public.set_mentoro_license_device_limit(
  p_license_id uuid, p_device_limit integer, p_actor_profile_id uuid, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_old smallint; v_active integer;
begin
  if not exists (select 1 from public.profile_roles r where r.user_id = p_actor_profile_id
    and r.role in ('ADMIN','SUPER_ADMIN') and r.revoked_at is null) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_device_limit is null or p_device_limit not between 1 and 10 then
    raise exception 'Device limit must be between 1 and 10' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  select l.device_limit into v_old from public.logbook_licenses l where l.id = p_license_id for update;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'error', 'license_not_found'); end if;
  select count(*)::integer into v_active from public.logbook_license_devices d
  where d.license_id = p_license_id and d.revoked_at is null;
  if p_device_limit < v_active then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'release_devices_first', 'active_devices', v_active);
  end if;
  update public.logbook_licenses set device_limit = p_device_limit, updated_at = pg_catalog.now()
  where id = p_license_id;
  insert into public.logbook_license_audit (license_id, actor_profile_id, event_type, reason, metadata)
  values (p_license_id, p_actor_profile_id, 'DEVICE_LIMIT_CHANGED', btrim(p_reason),
    pg_catalog.jsonb_build_object('from', v_old, 'to', p_device_limit));
  return pg_catalog.jsonb_build_object('ok', true, 'device_limit', p_device_limit);
end; $$;

create or replace function public.reissue_mentoro_license_key(
  p_license_id uuid, p_new_hash text, p_new_hint text, p_key_ciphertext text,
  p_actor_profile_id uuid, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_status text; v_released integer;
begin
  if not exists (select 1 from public.profile_roles r where r.user_id = p_actor_profile_id
    and r.role in ('ADMIN','SUPER_ADMIN') and r.revoked_at is null) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_new_hash !~ '^[0-9a-f]{64}$' or p_new_hint is null or length(p_new_hint) not between 4 and 12 then
    raise exception 'Invalid key details' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  select l.status into v_status from public.logbook_licenses l where l.id = p_license_id for update;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'error', 'license_not_found'); end if;
  if v_status <> 'ACTIVE' then return pg_catalog.jsonb_build_object('ok', false, 'error', 'license_not_active'); end if;
  -- The old key stops working at once, so devices activated with it are released too.
  update public.logbook_license_devices set revoked_at = pg_catalog.now(),
    revoked_by = p_actor_profile_id, revoke_reason = 'Key reissued'
  where license_id = p_license_id and revoked_at is null;
  get diagnostics v_released = row_count;
  update public.logbook_licenses set license_hash = p_new_hash, license_hint = p_new_hint,
    key_ciphertext = p_key_ciphertext, updated_at = pg_catalog.now()
  where id = p_license_id;
  insert into public.logbook_license_audit (license_id, actor_profile_id, event_type, reason, metadata)
  values (p_license_id, p_actor_profile_id, 'KEY_REISSUED', btrim(p_reason),
    pg_catalog.jsonb_build_object('released_devices', v_released, 'key_recoverable', p_key_ciphertext is not null));
  return pg_catalog.jsonb_build_object('ok', true, 'released_devices', v_released);
end; $$;

-- Deletes an account only when nothing in the platform still depends on it. Foreign keys protect clinical and
-- review records, so a user with records is refused (the whole attempt is rolled back) and should be suspended.
create or replace function public.admin_delete_user(
  p_user_id uuid, p_actor_profile_id uuid, p_confirm_email text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text; v_constraint text; v_revoked integer := 0;
begin
  if not exists (select 1 from public.profile_roles r where r.user_id = p_actor_profile_id
    and r.role in ('ADMIN','SUPER_ADMIN') and r.revoked_at is null) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  if p_user_id = p_actor_profile_id then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'cannot_delete_self');
  end if;
  if exists (select 1 from public.profile_roles r where r.user_id = p_user_id
    and r.role in ('ADMIN','SUPER_ADMIN') and r.revoked_at is null) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'cannot_delete_administrator');
  end if;
  select lower(p.email) into v_email from public.profiles p where p.id = p_user_id;
  if v_email is null then return pg_catalog.jsonb_build_object('ok', false, 'error', 'user_not_found'); end if;
  if p_confirm_email is null or lower(btrim(p_confirm_email)) <> v_email then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'confirmation_mismatch');
  end if;
  begin
    update public.logbook_licenses set status = 'REVOKED', revoked_at = pg_catalog.now(),
      revoked_by = p_actor_profile_id, revoke_reason = 'Account deleted', updated_at = pg_catalog.now()
    where lower(trainee_email) = v_email and status = 'ACTIVE';
    get diagnostics v_revoked = row_count;
    delete from public.profile_roles where user_id = p_user_id;
    delete from public.trainee_profiles where profile_id = p_user_id;
    delete from public.mentor_profiles where profile_id = p_user_id;
    delete from public.profiles where id = p_user_id;
    delete from auth.users where id = p_user_id;
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint = constraint_name;
    insert into public.logbook_license_audit (actor_profile_id, event_type, outcome, reason, metadata)
    values (p_actor_profile_id, 'USER_DELETE_BLOCKED', 'DENIED', btrim(p_reason),
      pg_catalog.jsonb_build_object('user_id', p_user_id, 'email', v_email, 'constraint', v_constraint));
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'user_has_records', 'constraint', v_constraint);
  end;
  insert into public.logbook_license_audit (actor_profile_id, event_type, reason, metadata)
  values (p_actor_profile_id, 'USER_DELETED', btrim(p_reason),
    pg_catalog.jsonb_build_object('user_id', p_user_id, 'email', v_email, 'revoked_licenses', v_revoked));
  return pg_catalog.jsonb_build_object('ok', true, 'revoked_licenses', v_revoked);
end; $$;

revoke all on function public.set_mentoro_license_device_limit(uuid,integer,uuid,text) from public, anon, authenticated;
revoke all on function public.reissue_mentoro_license_key(uuid,text,text,text,uuid,text) from public, anon, authenticated;
revoke all on function public.admin_delete_user(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.set_mentoro_license_device_limit(uuid,integer,uuid,text) to service_role;
grant execute on function public.reissue_mentoro_license_key(uuid,text,text,text,uuid,text) to service_role;
grant execute on function public.admin_delete_user(uuid,uuid,text,text) to service_role;
