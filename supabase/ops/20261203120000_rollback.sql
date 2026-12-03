-- Rollback for 20261203120000_add_direct_specialty_access.sql
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/ops/20261203120000_rollback.sql
--
-- The rollback refuses to run while any DIRECT enrollment or any specialty access row
-- exists: dropping the column would silently turn those enrollments into invalid
-- mentored rows. Resolve them first (reassign, cancel and archive), then run this.
--
-- It never deletes logbook instances, saved logbook state or audit rows.

BEGIN;

DO $guard$
DECLARE
  v_direct integer;
  v_access integer;
BEGIN
  SELECT count(*) INTO v_direct FROM public.training_enrollments WHERE kind = 'DIRECT';
  SELECT count(*) INTO v_access FROM public.trainee_specialty_access;

  IF v_direct > 0 OR v_access > 0 THEN
    RAISE EXCEPTION
      'Rollback blocked: % DIRECT enrollment(s) and % specialty access row(s) exist. Cancel and archive them, or delete them deliberately, before rolling back.',
      v_direct, v_access
      USING ERRCODE = '55000';
  END IF;
END;
$guard$;

-- Public wrappers first, then the private implementations.
DROP FUNCTION IF EXISTS public.request_specialty_access(uuid, text);
DROP FUNCTION IF EXISTS public.admin_decide_specialty_access(uuid, text, text, uuid);
DROP FUNCTION IF EXISTS public.admin_revoke_specialty_access(uuid, text);
DROP FUNCTION IF EXISTS public.get_my_logbook_summary(uuid);
DROP FUNCTION IF EXISTS public.admin_open_specialty_to_trainees(uuid, text);

DROP FUNCTION IF EXISTS app_private.request_specialty_access(uuid, text);
DROP FUNCTION IF EXISTS app_private.admin_decide_specialty_access(uuid, text, text, uuid);
DROP FUNCTION IF EXISTS app_private.admin_revoke_specialty_access(uuid, text);
DROP FUNCTION IF EXISTS app_private.get_my_logbook_summary(uuid);
DROP FUNCTION IF EXISTS app_private.admin_open_specialty_to_trainees(uuid, text);
DROP FUNCTION IF EXISTS app_private.is_registered_html_runtime(text);

DROP TABLE IF EXISTS public.trainee_specialty_access;
DROP TABLE IF EXISTS public.logbook_runtimes;

-- Restore the mentored-only shape.
ALTER TABLE public.training_enrollments
  DROP CONSTRAINT IF EXISTS training_enrollments_kind_requires_mentored_fields,
  DROP CONSTRAINT IF EXISTS training_enrollments_kind_check,
  DROP COLUMN IF EXISTS kind;

ALTER TABLE public.training_enrollments
  ALTER COLUMN source_application_id SET NOT NULL,
  ALTER COLUMN mentor_profile_id SET NOT NULL,
  ALTER COLUMN offering_id SET NOT NULL,
  ALTER COLUMN slot_id SET NOT NULL,
  ALTER COLUMN starts_at SET NOT NULL,
  ALTER COLUMN ends_at SET NOT NULL;

COMMIT;
