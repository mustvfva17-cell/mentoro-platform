-- The picks reach both surfaces the reviewer reads ----------------------------------------------
-- Where an applicant wants to train is stored as codes on the application. The queue payload and
-- the account file history both carry the codes and the names they resolve to, so the row card and
-- the file can print the picks without a second round trip and without the browser knowing the
-- reference list.

CREATE OR REPLACE FUNCTION app_private.admin_list_applications()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_applications jsonb;
  v_capacity jsonb;
BEGIN
  PERFORM app_private.expire_intake_offers();

  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'rank_sort'), '[]'::jsonb) INTO v_applications
  FROM (
    SELECT jsonb_build_object(
      'id', a.id,
      'profile_id', a.profile_id,
      'has_account', a.profile_id IS NOT NULL,
      'full_name', a.full_name,
      'email', a.email,
      'phone', coalesce(nullif(btrim(a.phone), ''), nullif(btrim(tp.contact_phone), '')),
      'note', a.note,
      'preferred_places', to_jsonb(a.preferred_places),
      'preferred_place_names', to_jsonb(public.training_places_for(a.preferred_places)),
      'status', a.status,
      'rank_position', a.rank_position,
      'waiting_position', CASE WHEN a.status IN ('WAITING', 'OFFERED')
                               THEN app_private.intake_waiting_position(a.id) ELSE NULL END,
      'submitted_at', a.submitted_at,
      'offer_expires_at', a.offer_expires_at,
      'mentor', coalesce(nullif(btrim(mp.display_name), ''), mentor.full_name, mentor.email),
      'specialty_id', a.specialty_id,
      'specialty_slug', s.slug,
      'specialty_ar', coalesce(s.name_ar, s.name_en),
      'specialty_en', s.name_en,
      -- The account behind the row.
      'account_created_at', pr.created_at,
      'account_status', pr.account_status,
      'email_confirmed', coalesce((SELECT u.email_confirmed_at IS NOT NULL
                                   FROM auth.users u WHERE u.id = a.profile_id), false),
      'university_name', tp.university_name,
      'year_of_study', tp.year_of_study,
      'graduation_year', tp.graduation_year,
      -- Object paths only. The bytes are fetched with a short-lived signed URL by the admin
      -- session, so this payload is useless to anyone without APPROVE_REQUESTS.
      'documents', doc.docs,
      'rank_sort', lpad(a.rank_position::text, 9, '0')
    ) AS row
    FROM public.intake_applications a
    JOIN public.specialties s ON s.id = a.specialty_id
    LEFT JOIN public.mentor_profiles mp ON mp.profile_id = a.mentor_profile_id
    LEFT JOIN public.profiles mentor ON mentor.id = a.mentor_profile_id
    LEFT JOIN public.profiles pr ON pr.id = a.profile_id
    LEFT JOIN public.trainee_profiles tp ON tp.profile_id = a.profile_id
    LEFT JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', d.id,
               'document_type', d.document_type,
               'status', d.status,
               'object_path', d.object_path,
               'created_at', d.created_at
             ) ORDER BY d.created_at DESC), '[]'::jsonb) AS docs
      FROM public.verification_documents d
      WHERE d.trainee_profile_id = a.profile_id
    ) doc ON true
    -- A declined application has left the queue. The row keeps its decision and its
    -- timestamp; it is simply not listed, so the list and every specialty total agree.
    WHERE a.status <> 'DECLINED'
  ) rows;

  SELECT coalesce(jsonb_agg(row ORDER BY row ->> 'specialty_en', row ->> 'mentor'), '[]'::jsonb) INTO v_capacity
  FROM (
    SELECT jsonb_build_object(
      'mentor_profile_id', c.mentor_profile_id,
      'mentor', coalesce(nullif(btrim(mp.display_name), ''), p.full_name, p.email),
      'specialty_id', c.specialty_id,
      'specialty_slug', s.slug,
      'specialty_ar', coalesce(s.name_ar, s.name_en),
      'specialty_en', s.name_en,
      'seats', c.seats,
      'taken', app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id),
      'free', c.seats - app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
    ) AS row
    FROM public.mentor_capacity c
    JOIN public.specialties s ON s.id = c.specialty_id
    JOIN public.mentor_profiles mp ON mp.profile_id = c.mentor_profile_id
    LEFT JOIN public.profiles p ON p.id = c.mentor_profile_id
  ) rows;

  RETURN jsonb_build_object('applications', v_applications, 'capacity', v_capacity);
END;
$$;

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
      'preferred_places', to_jsonb(a.preferred_places),
      'preferred_place_names', to_jsonb(public.training_places_for(a.preferred_places)),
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
