-- Trainee-side registration of an uploaded university card.
--
-- The portal lets a trainee upload the card image straight into the private
-- trainee-verification bucket, in a folder named after their own user id (the
-- storage policy already enforces that prefix). This function is the only way a
-- trainee can turn an uploaded object into a verification_documents row, and it
-- keeps three things true:
--   1. The path must sit in the caller's own folder and the object must exist in
--      the bucket and belong to the caller, so no row can point at another
--      trainee's file.
--   2. The row always lands as PENDING. Only an admin decides.
--   3. Document types stay inside the existing CHECK list.

CREATE OR REPLACE FUNCTION app_private.register_my_verification_document(
  p_object_path text,
  p_document_type text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before registering a document' USING ERRCODE = '28000';
  END IF;

  IF NOT (SELECT app_private.is_trainee()) THEN
    RAISE EXCEPTION 'Only a trainee can register a verification document' USING ERRCODE = '42501';
  END IF;

  IF p_document_type IS NULL
     OR p_document_type NOT IN ('UNIVERSITY_ID', 'ENROLLMENT_LETTER', 'OTHER') THEN
    RAISE EXCEPTION 'Unknown verification document type' USING ERRCODE = '22023';
  END IF;

  IF p_object_path IS NULL
     OR p_object_path = ''
     OR split_part(p_object_path, '/', 1) <> v_uid::text
     OR position('..' IN p_object_path) > 0 THEN
    RAISE EXCEPTION 'A document must be uploaded inside your own folder' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'trainee-verification'
      AND o.name = p_object_path
      AND o.owner = v_uid
  ) THEN
    RAISE EXCEPTION 'Upload the file before registering it' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.verification_documents (trainee_profile_id, bucket_id, object_path, document_type, status)
  VALUES (v_uid, 'trainee-verification', p_object_path, p_document_type, 'PENDING')
  ON CONFLICT (bucket_id, object_path) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT d.id INTO v_id
    FROM public.verification_documents d
    WHERE d.bucket_id = 'trainee-verification'
      AND d.object_path = p_object_path
      AND d.trainee_profile_id = v_uid;
  END IF;

  RETURN v_id;
END
$$;

REVOKE ALL ON FUNCTION app_private.register_my_verification_document(text, text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.register_my_verification_document(
  p_object_path text,
  p_document_type text DEFAULT 'UNIVERSITY_ID'
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT app_private.register_my_verification_document(p_object_path, p_document_type);
$$;

REVOKE ALL ON FUNCTION public.register_my_verification_document(text, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.register_my_verification_document(text, text)
  TO authenticated;
