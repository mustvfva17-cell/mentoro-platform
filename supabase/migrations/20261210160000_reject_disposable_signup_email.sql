create or replace function public.email_address_problem(p_email text)
returns text
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $fn$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_local text;
  v_domain text;
  v_labels text[];
  v_label text;
  v_tld text;
  v_disposable text[] := array[
    'mailinator.com','mailinator.net','guerrillamail.com','guerrillamail.net','guerrillamailblock.com',
    'sharklasers.com','10minutemail.com','10minutemail.net','tempmail.com','tempmail.net','tempmailo.com',
    'temp-mail.org','tempr.email','throwawaymail.com','yopmail.com','yopmail.fr','yopmail.net',
    'trashmail.com','getnada.com','dispostable.com','maildrop.cc','fakeinbox.com','mintemail.com',
    'spam4.me','mailnesia.com','moakt.com','emailondeck.com','discard.email','mailcatch.com',
    'mytemp.email','inboxkitten.com','1secmail.com','1secmail.net','1secmail.org','harakirimail.com',
    'mohmal.com','mail.tm','dropmail.me','spamgourmet.com','sneakemail.com','mailnull.com',
    'burnermail.io','mozmail.com','temporarymail.com','email-fake.com','mailpoof.com'
  ];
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

  if v_tld = any (array[
    'con', 'cmo', 'comm', 'comn', 'coom', 'ocm', 'cpm', 'vom', 'xom', 'nte', 'ner', 'orgg', 'ogr'
  ]::text[]) then
    return 'tld_typo';
  end if;

  if exists (
    select 1 from unnest(v_disposable) d
    where v_domain = d or v_domain like '%.' || d
  ) then
    return 'disposable';
  end if;

  return null;
end;
$fn$;

comment on function public.email_address_problem(text) is
  'Returns null for a plausible email address, or the rule it breaks: format, typo, tld_typo, disposable. Mirrors src/portal/email-check.js.';
