-- Administrator permissions, and the owner-only page that manages them.
--
-- Before this migration every administrator was all-powerful: app_private.is_platform_admin()
-- answered one yes/no question and every admin RPC trusted it. The owner asked for explicit,
-- limited permissions (approve student requests, manage doctors, manage enrollments, view
-- reports) with the rule that only he can add an administrator, remove one, or change what one
-- may do.
--
-- Three layers enforce that, and none of them is the interface:
--   1. profile_roles.permissions holds the explicit list. There is no INSERT/UPDATE policy on
--      profile_roles for any browser role, so the only way to write it is through the
--      owner-only functions below (or the service role).
--   2. Every admin RPC that acts on students, doctors, enrollments or reports now calls
--      app_private.require_admin_permission() before it touches anything. A refused call raises
--      42501 and changes nothing.
--   3. The SELECT policies on the same tables ask for the matching permission, so an
--      administrator without it cannot read the data around the action either.
--
-- The administration functions report what went wrong with these codes, so the page can say it
-- in Arabic instead of showing a Postgres sentence:
--   MR001 no account uses that email        MR004 already an administrator
--   MR002 the account has not confirmed     MR005 not an active administrator
--   MR003 the account has no profile       42501 refused: wrong role or missing permission
--
-- SUPER_ADMIN is the owner and is the only role that manages administrators. It holds every
-- permission implicitly; its permissions column stays empty so there is nothing to grant it.

-- ---------------------------------------------------------------------------
-- 1. The vocabulary and the column that holds it
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_permission_vocabulary()
RETURNS text[]
LANGUAGE sql IMMUTABLE
SET search_path = ''
AS $$
  SELECT ARRAY['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS']::text[];
$$;

ALTER TABLE public.profile_roles
  ADD COLUMN IF NOT EXISTS permissions text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE public.profile_roles
  DROP CONSTRAINT IF EXISTS profile_roles_permissions_known;
ALTER TABLE public.profile_roles
  ADD CONSTRAINT profile_roles_permissions_known CHECK (
    permissions <@ app_private.admin_permission_vocabulary()
  );

-- Only an ADMIN row carries a list. TRAINEE and MENTOR rows hold nothing, and the owner's
-- SUPER_ADMIN row holds nothing because it has everything.
ALTER TABLE public.profile_roles
  DROP CONSTRAINT IF EXISTS profile_roles_permissions_admin_only;
ALTER TABLE public.profile_roles
  ADD CONSTRAINT profile_roles_permissions_admin_only CHECK (
    role = 'ADMIN' OR cardinality(permissions) = 0
  );

COMMENT ON COLUMN public.profile_roles.permissions IS
  'Explicit administrator permissions (APPROVE_REQUESTS, MANAGE_DOCTORS, MANAGE_ENROLLMENTS, VIEW_REPORTS). Empty on TRAINEE, MENTOR and SUPER_ADMIN rows; the owner holds every permission by definition.';

-- Administrators who existed before this migration keep the access they had, so nobody is
-- locked out by the upgrade. The owner can then narrow each one on the Administrators page.
UPDATE public.profile_roles
SET permissions = app_private.admin_permission_vocabulary()
WHERE role = 'ADMIN'
  AND revoked_at IS NULL
  AND cardinality(permissions) = 0;

-- ---------------------------------------------------------------------------
-- 2. Who may do what
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.is_super_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profile_roles r
    WHERE r.user_id = auth.uid()
      AND r.role = 'SUPER_ADMIN'
      AND r.revoked_at IS NULL
  );
$$;

-- One question, one answer: does the signed-in administrator hold this permission? The owner
-- always does. An unknown permission is never granted.
CREATE OR REPLACE FUNCTION app_private.admin_can(p_permission text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_permission IS NULL
      OR p_permission <> ALL (app_private.admin_permission_vocabulary()) THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.profile_roles r
      WHERE r.user_id = auth.uid()
        AND r.revoked_at IS NULL
        AND (
          r.role = 'SUPER_ADMIN'
          OR (r.role = 'ADMIN' AND p_permission = ANY (r.permissions))
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION app_private.admin_can_any(p_permissions text[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM unnest(coalesce(p_permissions, '{}'::text[])) AS wanted
    WHERE app_private.admin_can(wanted)
  );
$$;

CREATE OR REPLACE FUNCTION app_private.require_admin_permission(p_permission text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in as an administrator' USING ERRCODE = '42501';
  END IF;
  IF NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform administrator role required' USING ERRCODE = '42501';
  END IF;
  IF NOT app_private.admin_can(p_permission) THEN
    RAISE EXCEPTION 'Your administrator role does not include the % permission', p_permission
      USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION app_private.require_any_admin_permission(p_permissions text[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in as an administrator' USING ERRCODE = '42501';
  END IF;
  IF NOT app_private.is_platform_admin() THEN
    RAISE EXCEPTION 'Active platform administrator role required' USING ERRCODE = '42501';
  END IF;
  IF NOT app_private.admin_can_any(p_permissions) THEN
    RAISE EXCEPTION 'Your administrator role does not include any of these permissions: %',
      array_to_string(coalesce(p_permissions, '{}'::text[]), ', ') USING ERRCODE = '42501';
  END IF;
END;
$$;

-- Managing administrators is the owner's alone, so it is checked as a role, not a permission.
-- Nothing else can grant it, which is what stops an administrator granting themselves more.
CREATE OR REPLACE FUNCTION app_private.require_super_admin()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in as the owner account' USING ERRCODE = '42501';
  END IF;
  IF NOT app_private.is_super_admin() THEN
    RAISE EXCEPTION 'Only the owner account can manage administrators' USING ERRCODE = '42501';
  END IF;
  RETURN v_actor;
END;
$$;

-- Clean, de-duplicated, upper-cased list. An unknown word is refused rather than dropped, so a
-- typo can never quietly widen or narrow somebody's access.
CREATE OR REPLACE FUNCTION app_private.normalize_admin_permissions(p_permissions text[])
RETURNS text[]
LANGUAGE plpgsql IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_clean text[];
  v_unknown text[];
BEGIN
  IF p_permissions IS NULL OR cardinality(p_permissions) = 0 THEN
    RETURN '{}'::text[];
  END IF;

  SELECT array_agg(DISTINCT upper(btrim(candidate)))
  INTO v_clean
  FROM unnest(p_permissions) AS candidate
  WHERE btrim(coalesce(candidate, '')) <> '';

  v_clean := coalesce(v_clean, '{}'::text[]);

  SELECT array_agg(unknown_permission)
  INTO v_unknown
  FROM unnest(v_clean) AS unknown_permission
  WHERE unknown_permission <> ALL (app_private.admin_permission_vocabulary());

  IF v_unknown IS NOT NULL THEN
    RAISE EXCEPTION 'Unknown administrator permission: %', array_to_string(v_unknown, ', ')
      USING ERRCODE = '22023';
  END IF;

  RETURN v_clean;
END;
$$;

REVOKE ALL ON FUNCTION app_private.admin_permission_vocabulary() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_permission_vocabulary() TO authenticated;
REVOKE ALL ON FUNCTION app_private.is_super_admin() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.is_super_admin() TO authenticated;
REVOKE ALL ON FUNCTION app_private.admin_can(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_can(text) TO authenticated;
REVOKE ALL ON FUNCTION app_private.admin_can_any(text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_can_any(text[]) TO authenticated;
REVOKE ALL ON FUNCTION app_private.require_admin_permission(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.require_admin_permission(text) TO authenticated;
REVOKE ALL ON FUNCTION app_private.require_any_admin_permission(text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.require_any_admin_permission(text[]) TO authenticated;
REVOKE ALL ON FUNCTION app_private.require_super_admin() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.require_super_admin() TO authenticated;
REVOKE ALL ON FUNCTION app_private.normalize_admin_permissions(text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.normalize_admin_permissions(text[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. The owner's administration functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_list_admins()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_admins jsonb;
  v_activity jsonb;
BEGIN
  v_actor := app_private.require_super_admin();

  v_admins := coalesce((
    SELECT jsonb_agg(entry ORDER BY (entry ->> 'is_owner')::boolean DESC, lower(entry ->> 'label'))
    FROM (
      SELECT jsonb_build_object(
        'user_id', r.user_id,
        'email', coalesce(p.email, u.email),
        'full_name', p.full_name,
        'label', coalesce(nullif(btrim(p.full_name), ''), p.email, u.email, r.user_id::text),
        'role', r.role,
        'is_owner', r.role = 'SUPER_ADMIN',
        'permissions', CASE
          WHEN r.role = 'SUPER_ADMIN' THEN app_private.admin_permission_vocabulary()
          ELSE r.permissions
        END,
        'granted_at', r.created_at,
        'granted_by', coalesce(nullif(btrim(bp.full_name), ''), bp.email, bu.email)
      ) AS entry
      FROM public.profile_roles r
      JOIN public.profiles p ON p.id = r.user_id
      LEFT JOIN auth.users u ON u.id = r.user_id
      LEFT JOIN public.profiles bp ON bp.id = r.granted_by
      LEFT JOIN auth.users bu ON bu.id = r.granted_by
      WHERE r.role IN ('ADMIN', 'SUPER_ADMIN')
        AND r.revoked_at IS NULL
    ) rows
  ), '[]'::jsonb);

  -- The last handful of administrator changes, so the owner can see what was done and by whom
  -- without opening the database. Same page, same permission: only the owner reads this.
  v_activity := coalesce((
    SELECT jsonb_agg(item ORDER BY item ->> 'at' DESC)
    FROM (
      SELECT jsonb_build_object(
        'action', a.action,
        'at', a.occurred_at,
        'actor', coalesce(nullif(btrim(actor.full_name), ''), actor.email, '—'),
        'target', coalesce(nullif(btrim(target.full_name), ''), target.email, a.metadata ->> 'email', '—'),
        'permissions', coalesce(a.metadata -> 'after', a.metadata -> 'permissions', '[]'::jsonb),
        'reason', a.reason
      ) AS item
      FROM public.audit_logs a
      LEFT JOIN public.profile_roles r ON r.id = a.entity_id AND a.entity_type = 'PROFILE_ROLE'
      LEFT JOIN public.profiles actor ON actor.id = a.actor_profile_id
      LEFT JOIN public.profiles target ON target.id = r.user_id
      WHERE a.action IN ('ADMIN_GRANTED', 'ADMIN_PERMISSIONS_CHANGED', 'ADMIN_REVOKED')
      ORDER BY a.occurred_at DESC
      LIMIT 20
    ) recent
  ), '[]'::jsonb);

  RETURN jsonb_build_object('admins', v_admins, 'activity', v_activity);
END;
$$;

CREATE OR REPLACE FUNCTION app_private.admin_add_admin(p_email text, p_permissions text[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_permissions text[];
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_user auth.users%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_role_id uuid;
BEGIN
  v_actor := app_private.require_super_admin();
  v_permissions := app_private.normalize_admin_permissions(p_permissions);

  IF v_email = '' OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Enter the email address of the account that should become an administrator'
      USING ERRCODE = '22023';
  END IF;
  IF length(v_email) > 320 THEN
    RAISE EXCEPTION 'That email address is too long' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_user
  FROM auth.users u
  WHERE lower(u.email) = v_email
  ORDER BY u.created_at
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No account uses %. The person signs up first, confirms their email, then you add them here.', v_email
      USING ERRCODE = 'MR001';
  END IF;
  IF v_user.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'That account has not confirmed its email address yet' USING ERRCODE = 'MR002';
  END IF;

  SELECT * INTO v_profile FROM public.profiles p WHERE p.id = v_user.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That account has no profile yet' USING ERRCODE = 'MR003';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profile_roles r
    WHERE r.user_id = v_user.id
      AND r.role IN ('ADMIN', 'SUPER_ADMIN')
      AND r.revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'That account is already an administrator' USING ERRCODE = 'MR004';
  END IF;

  INSERT INTO public.profile_roles (user_id, role, permissions, granted_by)
  VALUES (v_user.id, 'ADMIN', v_permissions, v_actor)
  RETURNING id INTO v_role_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, metadata)
  VALUES (
    v_actor, 'ADMIN_GRANTED', 'PROFILE_ROLE', v_role_id, 'SUCCESS',
    jsonb_build_object('email', v_email, 'permissions', to_jsonb(v_permissions))
  );

  RETURN jsonb_build_object(
    'user_id', v_user.id,
    'email', v_email,
    'role', 'ADMIN',
    'permissions', to_jsonb(v_permissions)
  );
END;
$$;

CREATE OR REPLACE FUNCTION app_private.admin_set_admin_permissions(p_user_id uuid, p_permissions text[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_permissions text[];
  v_role public.profile_roles%ROWTYPE;
  v_before text[];
BEGIN
  v_actor := app_private.require_super_admin();
  v_permissions := app_private.normalize_admin_permissions(p_permissions);

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Choose the administrator whose permissions you want to change' USING ERRCODE = '22023';
  END IF;
  -- Nobody edits their own row, the owner included: the owner has every permission already and
  -- there is no path here that hands an administrator more than the owner gave them.
  IF p_user_id = v_actor THEN
    RAISE EXCEPTION 'You cannot change your own administrator permissions' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_role
  FROM public.profile_roles r
  WHERE r.user_id = p_user_id
    AND r.role IN ('ADMIN', 'SUPER_ADMIN')
    AND r.revoked_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'That account is not an active administrator' USING ERRCODE = 'MR005';
  END IF;
  IF v_role.role = 'SUPER_ADMIN' THEN
    RAISE EXCEPTION 'The owner account holds every permission and cannot be edited here' USING ERRCODE = '42501';
  END IF;

  v_before := v_role.permissions;

  UPDATE public.profile_roles
  SET permissions = v_permissions
  WHERE id = v_role.id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, metadata)
  VALUES (
    v_actor, 'ADMIN_PERMISSIONS_CHANGED', 'PROFILE_ROLE', v_role.id, 'SUCCESS',
    jsonb_build_object(
      'user_id', p_user_id,
      'before', to_jsonb(v_before),
      'after', to_jsonb(v_permissions)
    )
  );

  RETURN jsonb_build_object(
    'user_id', p_user_id,
    'role', 'ADMIN',
    'permissions', to_jsonb(v_permissions)
  );
END;
$$;

CREATE OR REPLACE FUNCTION app_private.admin_remove_admin(p_user_id uuid, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_role public.profile_roles%ROWTYPE;
  v_now timestamptz := statement_timestamp();
BEGIN
  v_actor := app_private.require_super_admin();

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Choose the administrator you want to remove' USING ERRCODE = '22023';
  END IF;
  IF p_user_id = v_actor THEN
    RAISE EXCEPTION 'You cannot remove your own administrator access' USING ERRCODE = '42501';
  END IF;
  IF length(coalesce(v_reason, '')) > 1000 THEN
    RAISE EXCEPTION 'A removal reason must be 1000 characters or fewer' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_role
  FROM public.profile_roles r
  WHERE r.user_id = p_user_id
    AND r.role IN ('ADMIN', 'SUPER_ADMIN')
    AND r.revoked_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'That account is not an active administrator' USING ERRCODE = 'MR005';
  END IF;
  IF v_role.role = 'SUPER_ADMIN' THEN
    RAISE EXCEPTION 'The owner account cannot be removed' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profile_roles
  SET revoked_at = v_now
  WHERE id = v_role.id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, outcome, reason, metadata)
  VALUES (
    v_actor, 'ADMIN_REVOKED', 'PROFILE_ROLE', v_role.id, 'SUCCESS', v_reason,
    jsonb_build_object('user_id', p_user_id, 'permissions', to_jsonb(v_role.permissions))
  );

  RETURN jsonb_build_object('user_id', p_user_id, 'revoked', true);
END;
$$;

-- What the signed-in person may do, so the page can show the right tabs. Any signed-in account
-- may ask about itself; a trainee gets an empty answer rather than an error.
CREATE OR REPLACE FUNCTION app_private.my_admin_permissions()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'is_admin', app_private.is_platform_admin(),
    'is_owner', app_private.is_super_admin(),
    'permissions', CASE
      WHEN app_private.is_super_admin() THEN app_private.admin_permission_vocabulary()
      ELSE coalesce((
        SELECT r.permissions
        FROM public.profile_roles r
        WHERE r.user_id = auth.uid()
          AND r.role = 'ADMIN'
          AND r.revoked_at IS NULL
        LIMIT 1
      ), '{}'::text[])
    END
  );
$$;

REVOKE ALL ON FUNCTION app_private.admin_list_admins() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_list_admins() TO authenticated;
REVOKE ALL ON FUNCTION app_private.admin_add_admin(text, text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_add_admin(text, text[]) TO authenticated;
REVOKE ALL ON FUNCTION app_private.admin_set_admin_permissions(uuid, text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_set_admin_permissions(uuid, text[]) TO authenticated;
REVOKE ALL ON FUNCTION app_private.admin_remove_admin(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_remove_admin(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION app_private.my_admin_permissions() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.my_admin_permissions() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_admins()
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_super_admin();
  RETURN app_private.admin_list_admins();
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_add_admin(p_email text, p_permissions text[] DEFAULT '{}'::text[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_super_admin();
  RETURN app_private.admin_add_admin(p_email, p_permissions);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_admin_permissions(p_user_id uuid, p_permissions text[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_super_admin();
  RETURN app_private.admin_set_admin_permissions(p_user_id, p_permissions);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_admin(p_user_id uuid, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_super_admin();
  RETURN app_private.admin_remove_admin(p_user_id, p_reason);
END;
$$;

CREATE OR REPLACE FUNCTION public.my_admin_permissions()
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT app_private.my_admin_permissions();
$$;

REVOKE ALL ON FUNCTION public.admin_list_admins() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated;
REVOKE ALL ON FUNCTION public.admin_add_admin(text, text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_add_admin(text, text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_set_admin_permissions(uuid, text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_admin_permissions(uuid, text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_remove_admin(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_admin(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.my_admin_permissions() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.my_admin_permissions() TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Reports: the one screen the VIEW_REPORTS permission owns
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_report_summary()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- The permission is checked in the public wrapper, the same place every other admin action
  -- checks it, so there is one door and one rule.
  RETURN jsonb_build_object(
    'cards_awaiting_review', (
      SELECT count(DISTINCT d.trainee_profile_id) FROM public.verification_documents d
      WHERE d.status = 'PENDING'
    ),
    'requests_awaiting_decision', (
      SELECT count(*) FROM public.trainee_specialty_access a WHERE a.status = 'REQUESTED'
    ),
    'verified_trainees', (
      SELECT count(*) FROM public.profiles p WHERE p.account_status = 'VERIFIED'
    ),
    'active_enrollments', (
      SELECT count(*) FROM public.training_enrollments e WHERE e.status IN ('CONFIRMED', 'ACTIVE')
    ),
    'doctors_on_the_page', (
      SELECT count(*) FROM public.mentor_profiles m WHERE m.is_public AND m.profile_status = 'APPROVED'
    ),
    'specialties_open', (
      SELECT count(DISTINCT t.specialty_id)
      FROM public.logbook_templates t
      JOIN public.logbook_template_versions v ON v.template_id = t.id
      WHERE t.is_active AND v.status = 'PUBLISHED' AND v.is_assignable
    ),
    'entries_last_7_days', (
      SELECT count(*) FROM public.logbook_entries e WHERE e.created_at >= now() - interval '7 days'
    ),
    'generated_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION app_private.admin_report_summary() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION app_private.admin_report_summary() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_report_summary()
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('VIEW_REPORTS');
  RETURN app_private.admin_report_summary();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_report_summary() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_report_summary() TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. The existing admin actions now ask for the permission they belong to
-- ---------------------------------------------------------------------------
-- These wrappers are SECURITY INVOKER and were already the only public door into the
-- SECURITY DEFINER implementations, so the check sits in front of every write path.

-- Approving student requests -------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_review_trainee_verification(
  p_trainee_profile_id uuid,
  p_document_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');
  RETURN app_private.admin_review_trainee_verification(
    p_trainee_profile_id, p_document_id, p_decision, p_reason
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide_specialty_access(
  p_access_id uuid,
  p_decision text,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');
  RETURN app_private.admin_decide_specialty_access(p_access_id, p_decision, p_note, p_request_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_revoke_specialty_access(
  p_access_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');
  RETURN app_private.admin_revoke_specialty_access(p_access_id, p_reason);
END;
$$;

-- Managing doctors -----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_register_mentor(
  p_mentor_profile_id uuid,
  p_display_name text,
  p_professional_title text,
  p_institution text,
  p_bio text,
  p_make_public boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_DOCTORS');
  RETURN app_private.admin_register_mentor(
    p_mentor_profile_id, p_display_name, p_professional_title, p_institution, p_bio, p_make_public
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_register_mentor_by_email(
  p_mentor_email text,
  p_display_name text,
  p_professional_title text,
  p_institution text,
  p_bio text,
  p_make_public boolean
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_DOCTORS');
  RETURN app_private.admin_register_mentor_by_email(
    p_mentor_email, p_display_name, p_professional_title, p_institution, p_bio, p_make_public
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_mentor(
  p_profile_id uuid,
  p_display_name text,
  p_display_name_ar text,
  p_professional_title text,
  p_institution text,
  p_institution_ar text,
  p_specialty_id uuid,
  p_bio text,
  p_availability_note text,
  p_photo_path text,
  p_is_public boolean
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_DOCTORS');
  RETURN app_private.admin_upsert_mentor(
    p_profile_id, p_display_name, p_display_name_ar, p_professional_title, p_institution,
    p_institution_ar, p_specialty_id, p_bio, p_availability_note, p_photo_path, p_is_public
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_mentors()
RETURNS TABLE (
  profile_id uuid,
  display_name text,
  display_name_ar text,
  professional_title text,
  institution text,
  institution_ar text,
  specialty_id uuid,
  specialty_slug text,
  specialty_name_ar text,
  specialty_name_en text,
  bio text,
  photo_path text,
  availability_note text,
  profile_status text,
  is_public boolean,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_any_admin_permission(ARRAY['MANAGE_DOCTORS', 'VIEW_REPORTS']);
  RETURN QUERY SELECT * FROM app_private.admin_list_mentors();
END;
$$;

-- Managing enrollments -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_create_training_offering(
  p_mentor_profile_id uuid,
  p_specialty_id uuid,
  p_template_version_id uuid,
  p_title text,
  p_description text,
  p_delivery_mode text DEFAULT 'IN_PERSON',
  p_publish boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_create_training_offering(
    p_mentor_profile_id, p_specialty_id, p_template_version_id,
    p_title, p_description, p_delivery_mode, p_publish
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_training_slot(
  p_offering_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer DEFAULT 1
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_create_training_slot(p_offering_id, p_starts_at, p_ends_at, p_capacity);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_assign_trainee_logbook(
  p_trainee_profile_id uuid,
  p_template_version_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_assign_trainee_logbook(p_trainee_profile_id, p_template_version_id, p_reason);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_assign_trainee_enrollment_logbook(
  p_trainee_profile_id uuid,
  p_slot_id uuid,
  p_reason text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_assign_trainee_enrollment_logbook(
    p_trainee_profile_id, p_slot_id, p_reason, p_request_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_open_specialty_to_trainees(
  p_specialty_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_open_specialty_to_trainees(p_specialty_id, p_note);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_logbook_template_draft(
  p_specialty_id uuid,
  p_slug text,
  p_title text,
  p_description text,
  p_schema_definition jsonb,
  p_template_definition jsonb,
  p_source_notes text
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_create_logbook_template_draft(
    p_specialty_id, p_slug, p_title, p_description,
    p_schema_definition, p_template_definition, p_source_notes
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_logbook_template_version_draft(
  p_template_id uuid,
  p_schema_definition jsonb,
  p_template_definition jsonb,
  p_source_notes text
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  RETURN app_private.admin_create_logbook_template_version_draft(
    p_template_id, p_schema_definition, p_template_definition, p_source_notes
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_publish_logbook_template_version(
  p_version_id uuid,
  p_review_notes text
)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_ENROLLMENTS');
  PERFORM app_private.admin_publish_logbook_template_version(p_version_id, p_review_notes);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Reading the same data follows the same permissions
-- ---------------------------------------------------------------------------
-- A refused action is only half the promise: an administrator without the permission must not be
-- able to read the records around it either. VIEW_REPORTS is the read-only permission, so each
-- area accepts its own permission or VIEW_REPORTS.

DROP POLICY IF EXISTS profiles_read_own_or_admin ON public.profiles;
CREATE POLICY profiles_read_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(
      ARRAY['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS']
    ))
  );

DROP POLICY IF EXISTS profile_roles_read_own_or_admin ON public.profile_roles;
CREATE POLICY profile_roles_read_own_or_admin ON public.profile_roles
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(
      ARRAY['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS']
    ))
  );

DROP POLICY IF EXISTS trainee_profiles_read_own_or_admin ON public.trainee_profiles;
CREATE POLICY trainee_profiles_read_own_or_admin ON public.trainee_profiles
  FOR SELECT TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']))
  );

DROP POLICY IF EXISTS verification_documents_read_scoped ON public.verification_documents;
CREATE POLICY verification_documents_read_scoped ON public.verification_documents
  FOR SELECT TO authenticated
  USING (
    trainee_profile_id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']))
  );

DROP POLICY IF EXISTS trainee_specialty_access_read_in_scope ON public.trainee_specialty_access;
CREATE POLICY trainee_specialty_access_read_in_scope ON public.trainee_specialty_access
  FOR SELECT TO authenticated
  USING (
    trainee_profile_id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']))
  );

DROP POLICY IF EXISTS mentor_profiles_public_or_owner_read ON public.mentor_profiles;
CREATE POLICY mentor_profiles_public_or_owner_read ON public.mentor_profiles
  FOR SELECT TO anon, authenticated
  USING (
    (is_public AND profile_status = 'APPROVED')
    OR profile_id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(ARRAY['MANAGE_DOCTORS', 'VIEW_REPORTS']))
  );

DROP POLICY IF EXISTS audit_logs_admin_read ON public.audit_logs;
CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING ((SELECT app_private.admin_can('VIEW_REPORTS')));

-- notification_outbox is in the migration history but not in every deployed project yet, so the
-- policy is created only where the table exists; the rest of this file never depends on it.
DO $do$
BEGIN
  IF to_regclass('public.notification_outbox') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS notification_outbox_admin_read ON public.notification_outbox';
    EXECUTE 'CREATE POLICY notification_outbox_admin_read ON public.notification_outbox '
         || 'FOR SELECT TO authenticated USING ((SELECT app_private.admin_can(''VIEW_REPORTS'')))';
  END IF;
END;
$do$;

-- Storage: the university card an approver opens, and the doctor photos a doctor manager sets.
DROP POLICY IF EXISTS trainee_verification_read_own_or_admin ON storage.objects;
CREATE POLICY trainee_verification_read_own_or_admin ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'trainee-verification'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT app_private.admin_can_any(ARRAY['APPROVE_REQUESTS', 'VIEW_REPORTS']))
    )
  );

DROP POLICY IF EXISTS mentor_photos_admin_insert ON storage.objects;
CREATE POLICY mentor_photos_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mentor-photos'
    AND (SELECT app_private.admin_can('MANAGE_DOCTORS'))
  );

DROP POLICY IF EXISTS mentor_photos_admin_update ON storage.objects;
CREATE POLICY mentor_photos_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mentor-photos'
    AND (SELECT app_private.admin_can('MANAGE_DOCTORS'))
  );

DROP POLICY IF EXISTS mentor_photos_admin_delete ON storage.objects;
CREATE POLICY mentor_photos_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mentor-photos'
    AND (SELECT app_private.admin_can('MANAGE_DOCTORS'))
  );
