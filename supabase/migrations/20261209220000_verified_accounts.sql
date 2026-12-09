-- Everyone he has accepted ---------------------------------------------------------------------
-- The queue and the applicant board both start from a request, so a person he approved who has not
-- applied to any specialty appears nowhere. He asked for one tab holding every verified account,
-- applied or not, with the file reachable from the row.
--
-- Read-only, and it changes nothing about the lanes: this is a separate list on purpose.

CREATE OR REPLACE FUNCTION public.admin_list_verified_accounts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rows jsonb;
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'sort_key' DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'trainee_profile_id', p.id,
      'full_name', coalesce(nullif(btrim(p.full_name), ''), p.email),
      'email', p.email,
      'account_status', p.account_status,
      'created_at', p.created_at,
      'verified_at', p.verified_at,
      'contact_phone', tp.contact_phone,
      'university_name', tp.university_name,
      'year_of_study', tp.year_of_study,
      'graduation_year', tp.graduation_year,
      'pending_document', EXISTS (
        SELECT 1 FROM public.verification_documents d
        WHERE d.trainee_profile_id = p.id AND d.status = 'PENDING'
      ),
      'document_count', (SELECT count(*) FROM public.verification_documents d
                         WHERE d.trainee_profile_id = p.id),
      'live_applications', (SELECT count(*) FROM public.intake_applications a
                            WHERE a.profile_id = p.id
                              AND a.status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED')),
      'has_applied', EXISTS (SELECT 1 FROM public.intake_applications a WHERE a.profile_id = p.id),
      -- What the file would call a gap. The tab shows it on the row so a complete account and a
      -- thin one are told apart without opening anything.
      'missing_fields', to_jsonb(array_remove(ARRAY[
        CASE WHEN tp.university_name IS NULL OR btrim(tp.university_name) = '' THEN 'university' END,
        CASE WHEN tp.year_of_study IS NULL THEN 'year' END,
        CASE WHEN NOT EXISTS (SELECT 1 FROM public.verification_documents d
                              WHERE d.trainee_profile_id = p.id AND d.status = 'APPROVED')
             THEN 'document' END
      ], NULL)),
      'sort_key', to_char(coalesce(p.verified_at, p.created_at), 'YYYYMMDDHH24MISSUS')
    ) AS row
    FROM public.profiles p
    LEFT JOIN public.trainee_profiles tp ON tp.profile_id = p.id
    WHERE p.account_status = 'VERIFIED'
  ) rows;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_verified_accounts() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_verified_accounts() TO authenticated;

COMMENT ON FUNCTION public.admin_list_verified_accounts() IS
  'Every VERIFIED account, with or without an application, newest first, plus the fields the account file would call a gap. Feeds the الموثقون tab only; the queue and the lanes are unaffected.';
