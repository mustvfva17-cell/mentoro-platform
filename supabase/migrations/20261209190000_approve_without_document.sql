-- Approving an account without a document.
--
-- He approves from the account file even when there is no card, or when the profile is still
-- missing a university or a year. The card review function cannot carry that: it refuses a
-- decision with no document, and rightly so, because a document review needs a document.
-- This is the other decision: the account is verified on his word, and the record says so.
--
-- The audit row is the point. It names who approved, when, and that no document backed it,
-- and it carries the fields that were still missing at the moment of the decision. Nothing is
-- deleted, and the missing fields stay on the file so the gap is still visible afterwards.
CREATE OR REPLACE FUNCTION app_private.admin_approve_account_without_document(
  p_profile_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_missing text[];
  v_reason text;
BEGIN
  IF v_actor_id IS NULL OR NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform admin session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_profile_id FOR UPDATE;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Account not found';
  END IF;

  IF v_profile.account_status NOT IN ('PENDING_VERIFICATION', 'REJECTED') THEN
    RAISE EXCEPTION 'Account is not awaiting identity verification';
  END IF;

  v_missing := app_private.trainee_profile_missing_fields(p_profile_id);
  v_reason := coalesce(nullif(btrim(p_reason), ''), 'approved without a document');

  UPDATE public.profiles
  SET account_status = 'VERIFIED',
      verified_by = v_actor_id,
      verified_at = now(),
      verification_reason = v_reason,
      updated_at = now()
  WHERE id = p_profile_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, reason, metadata)
  VALUES (
    v_actor_id,
    'TRAINEE_VERIFICATION_APPROVED_WITHOUT_DOCUMENT',
    'PROFILE',
    p_profile_id,
    v_reason,
    jsonb_build_object('document_backed', false, 'missing_fields', to_jsonb(v_missing))
  );

  RETURN p_profile_id;
END;
$$;

REVOKE ALL ON FUNCTION app_private.admin_approve_account_without_document(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_approve_account_without_document(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_approve_account_without_document(
  p_profile_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');
  RETURN app_private.admin_approve_account_without_document(p_profile_id, p_reason);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_approve_account_without_document(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_account_without_document(uuid, text) TO authenticated;
