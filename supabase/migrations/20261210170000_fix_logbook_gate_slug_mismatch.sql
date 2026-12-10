-- The device gate keys a licence by the specialty slug, while the gate function and the portal both
-- speak in logbook directory slugs (the /logbooks/<dir>/ segment of the logbook URL). For every
-- specialty but one the two strings are identical. Anaesthesia's logbook lives in
-- /logbooks/anesthesia-icu/ but its specialty slug is anaesthesia-critical-care, so issuing a launch
-- ticket tried to insert a licence with a slug no specialty has: the insert tripped
-- logbook_licenses_specialty_slug_fkey, create_logbook_gate_ticket raised, the edge function answered
-- 503, the portal treated that as "not gated" and opened the logbook without a ticket, and the Pages
-- gate answered with the "open the logbook from the portal" card. The trainee was sent in a circle.
-- The same mismatch broke the hourly device re-check (validate_mentoro_license compares the licence
-- slug with the slug the gate sends), which would have shown the revoked card an hour later.
--
-- Resolve the directory slug to the specialty slug wherever a licence is looked up. Tickets stay
-- keyed by the directory slug, which is what the gate sends and redeems.

create or replace function public.resolve_logbook_specialty_slug(p_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select s.slug from public.specialties s where s.slug = p_slug),
    (select s.slug
       from public.logbook_template_versions tv
       join public.logbook_templates t on t.id = tv.template_id
       join public.specialties s on s.id = t.specialty_id
      where substring(tv.template_definition ->> 'html_path' from '^/logbooks/([a-z0-9-]+)/') = p_slug
      order by (tv.status = 'PUBLISHED') desc, tv.version_number desc
      limit 1),
    p_slug
  );
$$;

revoke all on function public.resolve_logbook_specialty_slug(text) from public, anon, authenticated;
grant execute on function public.resolve_logbook_specialty_slug(text) to service_role;

create or replace function public.create_logbook_gate_ticket(
  p_user uuid, p_instance_id uuid, p_ticket_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_trainee uuid; v_enroll_status text; v_instance_status text; v_slug text; v_specialty text;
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

  -- Licences are keyed by the specialty slug, which is not always the logbook directory slug.
  v_specialty := public.resolve_logbook_specialty_slug(v_slug);

  select l.id, l.status, l.expires_at into v_license_id, v_status, v_expires
  from public.logbook_licenses l
  where l.profile_id = p_user and l.specialty_slug = v_specialty and l.source = 'AUTO' for update;
  if not found then
    select coalesce(nullif(btrim(p.full_name), ''), 'Trainee') into v_label from public.profiles p where p.id = p_user;
    insert into public.logbook_licenses (
      license_hash, license_hint, trainee_label, trainee_email, specialty_slug,
      device_limit, issued_by, profile_id, source, notes
    ) select
      pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
        pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, 'UTF8')), 'hex'),
      'AUTO', left(coalesce(v_label, 'Trainee'), 120), nullif(lower(btrim(p.email)), ''), v_specialty,
      v_limit, p_user, p_user, 'AUTO', 'Issued automatically by the device gate'
    from public.profiles p where p.id = p_user
    returning id, status, expires_at into v_license_id, v_status, v_expires;
    insert into public.logbook_license_audit (license_id, actor_profile_id, event_type, metadata)
    values (v_license_id, p_user, 'ISSUED',
      pg_catalog.jsonb_build_object('specialty_slug', v_specialty, 'device_limit', v_limit, 'source', 'AUTO'));
  end if;
  if v_status <> 'ACTIVE' or (v_expires is not null and v_expires <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'access_revoked');
  end if;

  delete from public.logbook_gate_tickets where expires_at < pg_catalog.now() - interval '1 day';
  insert into public.logbook_gate_tickets (ticket_hash, license_id, specialty_slug, expires_at)
  values (p_ticket_hash, v_license_id, v_slug, pg_catalog.now() + interval '90 seconds');
  return pg_catalog.jsonb_build_object('ok', true, 'gated', true, 'slug', v_slug);
end; $$;

revoke all on function public.create_logbook_gate_ticket(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.create_logbook_gate_ticket(uuid, uuid, text) to service_role;

create or replace function public.validate_mentoro_license(
  p_device_token_hash text, p_installation_hash text, p_specialty_slug text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_license_id uuid; v_status text; v_expires_at timestamptz;
  v_trainee_label text; v_license_hint text; v_device_id uuid; v_specialty text;
begin
  if p_device_token_hash !~ '^[0-9a-f]{64}$' or p_installation_hash !~ '^[0-9a-f]{64}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'license_invalid');
  end if;
  v_specialty := public.resolve_logbook_specialty_slug(p_specialty_slug);
  select l.id, l.status, l.expires_at, l.trainee_label, l.license_hint, d.id
  into v_license_id, v_status, v_expires_at, v_trainee_label, v_license_hint, v_device_id
  from public.logbook_license_devices d
  join public.logbook_licenses l on l.id = d.license_id
  where d.device_token_hash = p_device_token_hash and d.installation_hash = p_installation_hash
    and d.revoked_at is null and l.specialty_slug = v_specialty
  for update of d, l;
  if not found or v_status <> 'ACTIVE'
     or (v_expires_at is not null and v_expires_at <= pg_catalog.now()) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'license_invalid');
  end if;
  update public.logbook_license_devices set last_validated_at = pg_catalog.now() where id = v_device_id;
  return pg_catalog.jsonb_build_object(
    'ok', true, 'license_id', v_license_id, 'device_id', v_device_id,
    'trainee_label', v_trainee_label, 'license_hint', v_license_hint,
    'expires_at', v_expires_at, 'valid_until', pg_catalog.now() + interval '7 days'
  );
end; $$;

revoke all on function public.validate_mentoro_license(text, text, text) from public, anon, authenticated;
grant execute on function public.validate_mentoro_license(text, text, text) to service_role;
