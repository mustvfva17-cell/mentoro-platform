-- Guard the signup email address where the account is actually created.
--
-- The portal checks the address in the form (src/portal/email-check.js) and offers the
-- correction. This migration is the other half of the same rule: GoTrue inserts the row
-- into auth.users, so a direct call to /auth/v1/signup with the public key cannot skip the
-- form and create an account on an address that will never receive the confirmation mail.
--
-- Refused: a malformed address (no real top-level domain, a space, a doubled or edge dot, a
-- label DNS cannot hold) and a domain that is a misspelling of a big provider (gamil.com,
-- gmail.co, gmail.con, hotmail.con ...) or that uses a top-level domain which does not
-- exist. Everything else passes, including any normal domain: this is not an allow-list.
--
-- Existing rows are untouched. The trigger runs on insert and on a change of email only,
-- so a user who is already in the table keeps working. Google sign-ups arrive with a
-- verified address and pass; phone-only rows carry no email and are skipped.
--
-- Rollback: drop trigger guard_signup_email_address on auth.users; drop function
-- public.guard_signup_email_address(); drop function public.email_address_problem(text);

create or replace function public.email_address_problem(p_email text)
returns text
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_local text;
  v_domain text;
  v_labels text[];
  v_label text;
  v_tld text;
begin
  if v_email = '' then return 'empty'; end if;
  if length(v_email) > 254 then return 'too_long'; end if;
  if v_email ~ '\s' then return 'space'; end if;
  if length(v_email) - length(replace(v_email, '@', '')) <> 1 then return 'at_count'; end if;

  v_local := split_part(v_email, '@', 1);
  v_domain := split_part(v_email, '@', 2);

  if v_local = '' or length(v_local) > 64 then return 'local_length'; end if;
  if v_local ~ '^\.' or v_local ~ '\.$' or v_local ~ '\.\.' then return 'local_dots'; end if;
  if v_local !~ '^[a-z0-9!#$%&''*+/=?^_`{|}~.-]+$' then return 'local_chars'; end if;

  if v_domain = '' or length(v_domain) > 253 then return 'domain_length'; end if;
  if v_domain ~ '^\.' or v_domain ~ '\.$' or v_domain ~ '\.\.' then return 'domain_dots'; end if;

  v_labels := string_to_array(v_domain, '.');
  if coalesce(array_length(v_labels, 1), 0) < 2 then return 'no_tld'; end if;

  foreach v_label in array v_labels loop
    if v_label !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' then return 'label'; end if;
  end loop;

  v_tld := v_labels[array_length(v_labels, 1)];
  if v_tld !~ '^[a-z]{2,24}$' then return 'tld'; end if;

  -- Same list as DOMAIN_TYPOS in src/portal/email-check.js.
  if v_domain = any (array[
    'gamil.com', 'gmai.com', 'gmaill.com', 'gmial.com', 'gmil.com',
    'gmail.co', 'gmail.con', 'gmail.cm', 'gmail.cmo', 'gmail.comm', 'gmail.comn', 'gmail.com.eg',
    'hotmial.com', 'hotmai.com', 'hotmal.com', 'hotmaill.com',
    'hotmail.co', 'hotmail.con', 'hotmail.cm', 'hotmail.comm',
    'outlok.com', 'outloo.com', 'outllook.com', 'outlook.co', 'outlook.con', 'outlook.comm',
    'yaho.com', 'yahooo.com', 'yhoo.com', 'yahoo.co', 'yahoo.con', 'yahoo.cm', 'yahoo.comm',
    'iclod.com', 'iclou.com', 'icloude.com', 'icloud.co', 'icloud.con', 'icloud.cm', 'icloud.comm'
  ]::text[]) then
    return 'typo';
  end if;

  -- Same list as TLD_TYPOS in src/portal/email-check.js: top-level domains that do not exist.
  if v_tld = any (array[
    'con', 'cmo', 'comm', 'comn', 'coom', 'ocm', 'cpm', 'vom', 'xom', 'nte', 'ner', 'orgg', 'ogr'
  ]::text[]) then
    return 'tld_typo';
  end if;

  return null;
end;
$$;

comment on function public.email_address_problem(text) is
  'Returns null for a plausible email address, or the name of the rule it breaks. Mirrors src/portal/email-check.js.';

create or replace function public.guard_signup_email_address()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_problem text;
begin
  if new.email is null or btrim(new.email) = '' then
    return new;
  end if;

  v_problem := public.email_address_problem(new.email);
  if v_problem is not null then
    raise exception 'signup email address rejected (%)', v_problem
      using errcode = 'check_violation',
            detail = 'The address cannot receive the confirmation mail.',
            hint = 'Correct the address in the signup form and try again.';
  end if;

  return new;
end;
$$;

comment on function public.guard_signup_email_address() is
  'Refuses an auth.users row whose email address cannot receive the confirmation mail.';

drop trigger if exists guard_signup_email_address on auth.users;
create trigger guard_signup_email_address
before insert or update of email on auth.users
for each row execute function public.guard_signup_email_address();
