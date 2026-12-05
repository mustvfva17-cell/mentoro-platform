-- Logbook device gate (phase 1).
--
-- A logbook link alone must grant nothing. A trainee opens a logbook from the portal, the portal
-- asks for a one-use launch ticket, and the logbook route (a Pages Function) trades that ticket for
-- a signed device cookie. Each trainee+specialty gets an internal license (never shown to them) with a
-- device limit; the existing logbook_license_devices table counts the devices.
--
-- DORMANT BY DEFAULT: gate_mode = 'off' and gated_specialties = '{}'. Applying this migration changes
-- nothing for anyone until an administrator turns the gate on for a specialty. Setting gate_mode back to
-- 'off' is the kill switch. Existing licenses (pediatrics, general-surgery, medical-oncology) are untouched.
--
-- Only the server-side service role can touch any of this. No browser grants.

alter table public.logbook_licenses
  add column if not exists profile_id uuid null references public.profiles(id) on delete set null,
  add column if not exists source text not null default 'ADMIN';

alter table public.logbook_licenses drop constraint if exists logbook_licenses_source_check;
alter table public.logbook_licenses
  add constraint logbook_licenses_source_check check (source in ('ADMIN', 'AUTO'));

-- One automatic license per trainee and specialty, whatever its status, so an administrator's
-- revoke is never undone by the trainee opening the logbook again.
create unique index if not exists logbook_licenses_one_auto_per_trainee
  on public.logbook_licenses (profile_id, specialty_slug) where source = 'AUTO';

alter table public.logbook_license_audit drop constraint if exists logbook_license_audit_event_type_check;
alter table public.logbook_license_audit
  add constraint logbook_license_audit_event_type_check check (event_type in (
    'ISSUED','ACTIVATED','LICENSE_REVOKED','DEVICE_REVOKED','DEVICES_RESET',
    'KEY_VIEWED','KEY_REISSUED','DEVICE_LIMIT_CHANGED','USER_DELETED','USER_DELETE_BLOCKED',
    'DEVICE_LIMIT_HIT','GATE_SETTINGS_CHANGED'));

create table if not exists public.logbook_gate_settings (
  singleton boolean primary key default true check (singleton),
  gate_mode text not null default 'off' check (gate_mode in ('off', 'enforce')),
  gated_specialties text[] not null default '{}' check (cardinality(gated_specialties) <= 30),
  default_device_limit smallint not null default 2 check (default_device_limit between 1 and 10),
  updated_by uuid null references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.logbook_gate_settings (singleton) values (true) on conflict do nothing;

create table if not exists public.logbook_gate_tickets (
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  license_id uuid not null references public.logbook_licenses(id) on delete cascade,
  specialty_slug text not null,
  expires_at timestamptz not null,
  used_at timestamptz null,
  created_at timestamptz not null default now()
);
create index if not exists logbook_gate_tickets_expiry on public.logbook_gate_tickets (expires_at);

alter table public.logbook_gate_settings enable row level security;
alter table public.logbook_gate_tickets enable row level security;
revoke all on table public.logbook_gate_settings, public.logbook_gate_tickets from public, anon, authenticated;
grant all on table public.logbook_gate_settings, public.logbook_gate_tickets to service_role;

-- Public status the gate reads (through the edge function): mode and which specialties.
create or replace function public.get_logbook_gate_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'mode', s.gate_mode, 'specialties', s.gated_specialties, 'defaultDeviceLimit', s.default_device_limit)
  from public.logbook_gate_settings s where s.singleton;
$$;

create or replace function public.set_logbook_gate_settings(
  p_actor uuid, p_mode text, p_specialties text[], p_default_limit integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_new jsonb;
begin
  if not exists (select 1 from public.profile_roles r
                 where r.user_id = p_actor and r.role in ('ADMIN','SUPER_ADMIN') and r.revoked_at is null) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_mode not in ('off', 'enforce')
     or p_default_limit is null or p_default_limit not between 1 and 10
     or p_specialties is null or cardinality(p_specialties) > 30
     or exists (select 1 from pg_catalog.unnest(p_specialties) x
                where not exists (select 1 from public.specialties s where s.slug = x and s.is_active)) then
    raise exception 'Invalid gate settings' using errcode = '22023';
  end if;
  select public.get_logbook_gate_status() into v_old;
  update public.logbook_gate_settings
  set gate_mode = p_mode, gated_specialties = p_specialties,
      default_device_limit = p_default_limit, updated_by = p_actor, updated_at = pg_catalog.now()
  where singleton;
  select public.get_logbook_gate_status() into v_new;
  insert into public.logbook_license_audit (actor_profile_id, event_type, metadata)
  values (p_actor, 'GATE_SETTINGS_CHANGED', pg_catalog.jsonb_build_object('from', v_old, 'to', v_new));
  return pg_catalog.jsonb_build_object('ok', true, 'settings', v_new);
end; $$;

-- Called by the edge function for a signed-in trainee who taps "open logbook".
-- Returns gated:false (open as before) unless the gate is enforcing for that specialty.
create or replace function public.create_logbook_gate_ticket(
  p_user uuid, p_instance_id uuid, p_ticket_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_trainee uuid; v_enroll_status text; v_instance_status text; v_slug text;
  v_mode text; v_gated text[]; v_limit smallint;
  v_license_id uuid; v_status text; v_expires timestamptz; v_label text;
begin
  if p_ticket_hash !~ '^[0-9a-f]{64}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_allowed');
  end if;
  select e.trainee_profile_id, e.status, i.status,
         substring(v.template_definition ->> 'html_path' from '^/logbooks/([a-z0-9-]+)/')
  into v_trainee, v_enroll_status, v_instance_status, v_slug
  from public.logbook_instances i
  join public.training_enrollments e on e.id = i.enrollment_id
  join public.logbook_template_versions v on v.id = i.template_version_id
  where i.id = p_instance_id;
  if not found or v_trainee is distinct from p_user
     or v_enroll_status not in ('CONFIRMED', 'ACTIVE') or v_instance_status <> 'ACTIVE' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'not_allowed');
  end if;

  select s.gate_mode, s.gated_specialties, s.default_device_limit into v_mode, v_gated, v_limit
  from public.logbook_gate_settings s where s.singleton;
  if v_mode <> 'enforce' or v_slug is null or not (v_slug = any (v_gated)) then
    return pg_catalog.jsonb_build_object('ok', true, 'gated', false);
  end if;

  select l.id, l.status, l.expires_at into v_license_id, v_status, v_expires
  from public.logbook_licenses l
  where l.profile_id = p_user and l.specialty_slug = v_slug and l.source = 'AUTO' for update;
  if not found then
    select coalesce(nullif(btrim(p.full_name), ''), 'Trainee') into v_label from public.profiles p where p.id = p_user;
    insert into public.logbook_licenses (
      license_hash, license_hint, trainee_label, trainee_email, specialty_slug,
      device_limit, issued_by, profile_id, source, notes
    ) select
      pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
        pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, 'UTF8')), 'hex'),
      'AUTO', left(coalesce(v_label, 'Trainee'), 120), nullif(lower(btrim(p.email)), ''), v_slug,
      v_limit, p_user, p_user, 'AUTO', 'Issued automatically by the device gate'
    from public.profiles p where p.id = p_user
    returning id, status, expires_at into v_license_id, v_status, v_expires;
    insert into public.logbook_license_audit (license_id, actor_profile_id, event_type, metadata)
    values (v_license_id, p_user, 'ISSUED',
      pg_catalog.jsonb_build_object('specialty_slug', v_slug, 'device_limit', v_limit, 'source', 'AUTO'));
  end if;
  if v_status <> 'ACTIVE' or (v_expires is not null and v_expires <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'access_revoked');
  end if;

  delete from public.logbook_gate_tickets where expires_at < pg_catalog.now() - interval '1 day';
  insert into public.logbook_gate_tickets (ticket_hash, license_id, specialty_slug, expires_at)
  values (p_ticket_hash, v_license_id, v_slug, pg_catalog.now() + interval '90 seconds');
  return pg_catalog.jsonb_build_object('ok', true, 'gated', true, 'slug', v_slug);
end; $$;

-- Called by the edge function for the Pages gate: trade a launch ticket for a registered device.
create or replace function public.redeem_logbook_gate_ticket(
  p_ticket_hash text, p_specialty_slug text, p_installation_hash text, p_device_token_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_license_id uuid; v_status text; v_expires timestamptz; v_limit smallint; v_label text;
  v_device_id uuid; v_active integer;
begin
  if p_ticket_hash !~ '^[0-9a-f]{64}$' or p_installation_hash !~ '^[0-9a-f]{64}$'
     or p_device_token_hash !~ '^[0-9a-f]{64}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ticket_invalid');
  end if;
  select t.license_id into v_license_id from public.logbook_gate_tickets t
  where t.ticket_hash = p_ticket_hash and t.specialty_slug = p_specialty_slug
    and t.used_at is null and t.expires_at > pg_catalog.now() for update;
  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'ticket_invalid');
  end if;
  select l.status, l.expires_at, l.device_limit, l.trainee_label into v_status, v_expires, v_limit, v_label
  from public.logbook_licenses l where l.id = v_license_id for update;
  if v_status <> 'ACTIVE' or (v_expires is not null and v_expires <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'access_revoked');
  end if;

  select d.id into v_device_id from public.logbook_license_devices d
  where d.license_id = v_license_id and d.installation_hash = p_installation_hash and d.revoked_at is null for update;
  if found then
    update public.logbook_license_devices
    set device_token_hash = p_device_token_hash, last_validated_at = pg_catalog.now() where id = v_device_id;
  else
    select count(*)::integer into v_active from public.logbook_license_devices d
    where d.license_id = v_license_id and d.revoked_at is null;
    if v_active >= v_limit then
      insert into public.logbook_license_audit (license_id, event_type, outcome, metadata)
      values (v_license_id, 'DEVICE_LIMIT_HIT', 'DENIED',
        pg_catalog.jsonb_build_object('device_limit', v_limit, 'specialty_slug', p_specialty_slug));
      return pg_catalog.jsonb_build_object('ok', false, 'error', 'device_limit_reached', 'deviceLimit', v_limit);
    end if;
    insert into public.logbook_license_devices (license_id, installation_hash, device_token_hash)
    values (v_license_id, p_installation_hash, p_device_token_hash) returning id into v_device_id;
    insert into public.logbook_license_audit (license_id, device_id, event_type, metadata)
    values (v_license_id, v_device_id, 'ACTIVATED',
      pg_catalog.jsonb_build_object('specialty_slug', p_specialty_slug, 'source', 'GATE'));
  end if;
  update public.logbook_gate_tickets set used_at = pg_catalog.now() where ticket_hash = p_ticket_hash;
  return pg_catalog.jsonb_build_object('ok', true, 'deviceId', v_device_id, 'traineeLabel', v_label);
end; $$;

revoke all on function public.get_logbook_gate_status() from public, anon, authenticated;
revoke all on function public.set_logbook_gate_settings(uuid, text, text[], integer) from public, anon, authenticated;
revoke all on function public.create_logbook_gate_ticket(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.redeem_logbook_gate_ticket(text, text, text, text) from public, anon, authenticated;
grant execute on function public.get_logbook_gate_status() to service_role;
grant execute on function public.set_logbook_gate_settings(uuid, text, text[], integer) to service_role;
grant execute on function public.create_logbook_gate_ticket(uuid, uuid, text) to service_role;
grant execute on function public.redeem_logbook_gate_ticket(text, text, text, text) to service_role;
