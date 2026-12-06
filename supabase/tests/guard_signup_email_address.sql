-- Rollback-only test for the signup email guard (20261207020000_guard_signup_email_address.sql).
-- Only calls the validation function; nothing is written. Run against any database that has
-- the migration applied, then read the "ok" notices.
BEGIN;

DO $test$
DECLARE
  v_address text;
  v_accepted text[] := ARRAY[
    -- real addresses, including the ones this platform's own users and admins have
    'saleemlamees6@gmail.com',
    'mustvfva17@gmail.com',
    'mustvfva17+mentorotest1@gmail.com',
    'mustafaelwazan@std.mans.edu.eg',
    'mentoro.eg@gmail.com',
    'user@mail.com',
    'user@proton.me',
    'user@hotmail.co.uk',
    'user@yahoo.co.jp',
    'user@sub.domain.co.uk',
    'user@my-clinic.com',
    'USER@GMAIL.COM'
  ];
  v_refused text[] := ARRAY[
    -- the five addresses production collected before this guard existed
    'zahraabdelfattah26@gamil.com',
    'shamsaly401@gmai.com',
    'amr.esam881@gmail.co',
    'ihonnz@3phphjik',
    -- provider misspellings and non-existent top-level domains
    'someone@gmail.con',
    'someone@hotmail.con',
    'someone@yahoo.con',
    'someone@icloud.con',
    'someone@company.con',
    -- malformed
    'no-at-sign.example.com',
    'a b@gmail.com',
    'double..dot@gmail.com',
    '.start@gmail.com',
    'user@-leading-hyphen.com',
    'user@gmail',
    'user@gmail..com',
    'user@gmail.com.'
  ];
BEGIN
  FOREACH v_address IN ARRAY v_accepted LOOP
    IF public.email_address_problem(v_address) IS NOT NULL THEN
      RAISE EXCEPTION 'a real address was refused: % (%)', v_address, public.email_address_problem(v_address);
    END IF;
  END LOOP;

  FOREACH v_address IN ARRAY v_refused LOOP
    IF public.email_address_problem(v_address) IS NULL THEN
      RAISE EXCEPTION 'a wrong address was accepted: %', v_address;
    END IF;
  END LOOP;

  RAISE NOTICE 'ok: % real addresses accepted, % wrong addresses refused', array_length(v_accepted, 1), array_length(v_refused, 1);
END
$test$;

ROLLBACK;
