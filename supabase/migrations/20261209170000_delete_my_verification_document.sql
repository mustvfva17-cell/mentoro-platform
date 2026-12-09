-- A trainee can take back a document they uploaded, as long as it has not been approved.
--
-- The card upload now shows a preview and asks for confirmation before anything is saved, and
-- the same screen offers to remove or replace what is already there. Removing the row is the
-- database half of that; the storage object is removed by the caller with the path this returns.
--
-- An approved card stays: it is what verified the account, and the review record has to keep
-- pointing at something. Nothing else is touched, and no other trainee's document is reachable.

CREATE OR REPLACE FUNCTION public.delete_my_verification_document(p_document_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_doc public.verification_documents%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'MR001';
  END IF;

  SELECT * INTO v_doc
  FROM public.verification_documents d
  WHERE d.id = p_document_id
    AND d.trainee_profile_id = v_uid
  FOR UPDATE;

  IF v_doc.id IS NULL THEN
    RAISE EXCEPTION 'That document is not on your account' USING ERRCODE = 'MR021';
  END IF;

  IF v_doc.status = 'APPROVED' THEN
    RAISE EXCEPTION 'An approved card cannot be removed' USING ERRCODE = 'MR022';
  END IF;

  DELETE FROM public.verification_documents WHERE id = v_doc.id;

  RETURN v_doc.object_path;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_verification_document(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.delete_my_verification_document(uuid) TO authenticated;
