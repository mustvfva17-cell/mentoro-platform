-- The public doctors page reads mentor_profiles with the publishable key, so a signed-out
-- visitor queries as `anon`. Since 2026-12-08 that read policy also calls
-- app_private.admin_can_any(...), and anon has no EXECUTE on that helper, so the whole
-- query failed with "permission denied for function admin_can_any" and the page could not
-- list a single doctor. The policy is split: signed-in users keep the administrator clause,
-- and visitors get a policy that states only the public condition.
DROP POLICY IF EXISTS mentor_profiles_public_or_owner_read ON public.mentor_profiles;
CREATE POLICY mentor_profiles_public_or_owner_read ON public.mentor_profiles
  FOR SELECT TO authenticated
  USING (
    (is_public AND profile_status = 'APPROVED')
    OR profile_id = (SELECT auth.uid())
    OR (SELECT app_private.admin_can_any(ARRAY['MANAGE_DOCTORS', 'VIEW_REPORTS']))
  );

DROP POLICY IF EXISTS mentor_profiles_public_visitor_read ON public.mentor_profiles;
CREATE POLICY mentor_profiles_public_visitor_read ON public.mentor_profiles
  FOR SELECT TO anon
  USING (is_public AND profile_status = 'APPROVED');
