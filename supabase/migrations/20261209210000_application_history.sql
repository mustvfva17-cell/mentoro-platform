-- Every attempt a profile has made ---------------------------------------------------------------
-- The queue deliberately hides DECLINED rows so its totals and the specialty counters agree. The
-- account file is the other question: when he opens a person he needs to see that this applicant
-- was refused before, on which specialty, and when, next to the live attempt. So the history is
-- read on its own, per profile, and never feeds the lanes.
--
-- Read-only. Guarded by the same permission the queue itself needs.

CREATE OR REPLACE FUNCTION public.admin_application_history(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rows jsonb;
BEGIN
  IF p_profile_id IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'sort_key' DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'id', a.id,
      'status', a.status,
      'note', a.note,
      'submitted_at', a.submitted_at,
      'decided_at', a.decided_at,
      'specialty_id', a.specialty_id,
      'specialty_ar', coalesce(s.name_ar, s.name_en),
      'specialty_en', s.name_en,
      'rank_position', a.rank_position,
      'waiting_position', CASE WHEN a.status IN ('WAITING', 'OFFERED')
                               THEN app_private.intake_waiting_position(a.id) ELSE NULL END,
      'sort_key', to_char(a.submitted_at, 'YYYYMMDDHH24MISSUS')
    ) AS row
    FROM public.intake_applications a
    JOIN public.specialties s ON s.id = a.specialty_id
    WHERE a.profile_id = p_profile_id
  ) rows;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_application_history(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_application_history(uuid) TO authenticated;

COMMENT ON FUNCTION public.admin_application_history(uuid) IS
  'Every intake attempt for one profile, every status including DECLINED, newest first. For the account file only: it does not affect the queue or any lane count.';
