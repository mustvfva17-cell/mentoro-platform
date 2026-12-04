-- A durable record of the messages the platform owes a trainee when an admin decides
-- on specialty access. Nothing sends from here: the outbox exists so a decision never
-- depends on a mail provider being configured, and so adding one later cannot lose the
-- messages made in the meantime. No identity images and no clinical content go in here.

CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('ACCESS_APPROVED', 'ACCESS_REJECTED', 'ACCESS_REVOKED')),
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS notification_outbox_pending_idx
  ON public.notification_outbox (status, created_at);

ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_outbox_admin_read ON public.notification_outbox;
CREATE POLICY notification_outbox_admin_read
ON public.notification_outbox FOR SELECT TO authenticated
USING (app_private.is_platform_admin());

REVOKE ALL ON public.notification_outbox FROM anon, authenticated;
GRANT SELECT ON public.notification_outbox TO authenticated;

CREATE OR REPLACE FUNCTION app_private.enqueue_access_decision_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_specialty_ar text;
  v_specialty_en text;
  v_kind text;
  v_subject text;
  v_body text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;
  IF NEW.status NOT IN ('APPROVED', 'REJECTED', 'REVOKED') THEN
    RETURN NEW;
  END IF;

  v_kind := CASE NEW.status
    WHEN 'APPROVED' THEN 'ACCESS_APPROVED'
    WHEN 'REJECTED' THEN 'ACCESS_REJECTED'
    ELSE 'ACCESS_REVOKED'
  END;

  SELECT coalesce(p.full_name, p.email, '') INTO v_name
  FROM public.profiles p WHERE p.id = NEW.trainee_profile_id;

  SELECT s.name_ar, s.name_en INTO v_specialty_ar, v_specialty_en
  FROM public.specialties s WHERE s.id = NEW.specialty_id;

  IF v_kind = 'ACCESS_APPROVED' THEN
    v_subject := 'تم قبول طلبك في mentoro';
    v_body := 'مرحبًا ' || v_name || '،' || chr(10) || chr(10)
      || 'تم قبول طلبك في تخصص ' || coalesce(v_specialty_ar, v_specialty_en, '') || '.' || chr(10)
      || 'يمكنك الآن تسجيل الدخول إلى بوابة المتدرب وفتح لوجبوك تخصصك من الصفحة الرئيسية.' || chr(10) || chr(10)
      || 'فريق mentoro';
  ELSIF v_kind = 'ACCESS_REJECTED' THEN
    v_subject := 'بخصوص طلبك في mentoro';
    v_body := 'مرحبًا ' || v_name || '،' || chr(10) || chr(10)
      || 'راجع فريق mentoro طلبك في تخصص ' || coalesce(v_specialty_ar, v_specialty_en, '') || '، ولم يُعتمد في هذه المرة.' || chr(10)
      || 'يمكنك التواصل معنا لمعرفة ما ينقص، أو تقديم طلب جديد لاحقًا.' || chr(10) || chr(10)
      || 'فريق mentoro';
  ELSE
    v_subject := 'تحديث على وصولك في mentoro';
    v_body := 'مرحبًا ' || v_name || '،' || chr(10) || chr(10)
      || 'تم إيقاف وصولك إلى لوجبوك ' || coalesce(v_specialty_ar, v_specialty_en, '') || '.' || chr(10)
      || 'سجلّك السابق محفوظ، ويمكنك التواصل معنا لأي استفسار.' || chr(10) || chr(10)
      || 'فريق mentoro';
  END IF;

  INSERT INTO public.notification_outbox (recipient_profile_id, kind, subject, body)
  VALUES (NEW.trainee_profile_id, v_kind, v_subject, v_body);

  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION app_private.enqueue_access_decision_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trainee_specialty_access_enqueue_notification ON public.trainee_specialty_access;
CREATE TRIGGER trainee_specialty_access_enqueue_notification
AFTER UPDATE OF status ON public.trainee_specialty_access
FOR EACH ROW
EXECUTE FUNCTION app_private.enqueue_access_decision_notification();
