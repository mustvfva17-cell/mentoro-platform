-- Intake, ranking and the waiting list for the free Mentoro model.
--
-- The shape of the problem: anyone can apply for a specialty without an account. Applications are
-- ordered by when they arrived, the owner can reorder by hand, each mentor carries a seat count per
-- specialty, and an applicant who cannot be seated waits in a numbered list. When a seat frees, the
-- next in line is offered it for 48 hours; an offer that lapses passes down the list.
--
-- Decisions worth naming:
--   * rank_position is the single source of order. It is assigned on insert from the submission
--     order and moved by the owner; ties are impossible because the pair (specialty, rank) is
--     unique. submitted_at keeps full precision and the row id breaks any historical tie.
--   * the waiting position is computed on read from rank_position, never stored, so it cannot drift.
--   * every table is closed to anon and authenticated. The public form reaches one SECURITY DEFINER
--     function that takes the applicant's own details, and the applicant reads their own status
--     through a 32-character token. Neither returns a mentor name or another applicant's row.
--   * offers expire lazily: every admin read and every applicant status read calls
--     app_private.expire_intake_offers() first, so a lapsed offer passes down the list without a
--     scheduler.
--
-- Additive only: no existing table, policy or function is dropped or altered.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
CREATE TABLE public.intake_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (position('@' IN email) > 1),
  phone text CHECK (phone IS NULL OR length(btrim(phone)) BETWEEN 4 AND 32),
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE RESTRICT,
  note text CHECK (note IS NULL OR length(note) <= 1000),
  status text NOT NULL DEFAULT 'UNDER_REVIEW'
    CHECK (status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED', 'DECLINED', 'EXPIRED')),
  submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  rank_position integer NOT NULL CHECK (rank_position > 0),
  mentor_profile_id uuid REFERENCES public.mentor_profiles(profile_id) ON DELETE SET NULL,
  offered_at timestamptz,
  offer_expires_at timestamptz,
  decided_at timestamptz,
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status_token text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intake_applications_offer_window CHECK (
    (status = 'OFFERED' AND offered_at IS NOT NULL AND offer_expires_at IS NOT NULL)
    OR status <> 'OFFERED'
  ),
  CONSTRAINT intake_applications_rank_unique UNIQUE (specialty_id, rank_position) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX intake_applications_specialty_rank_idx
  ON public.intake_applications (specialty_id, rank_position);

CREATE INDEX intake_applications_open_offers_idx
  ON public.intake_applications (offer_expires_at)
  WHERE status = 'OFFERED';

-- One live application per email per specialty. A declined or expired application may reapply.
CREATE UNIQUE INDEX intake_applications_one_live_per_email_specialty
  ON public.intake_applications (lower(btrim(email)), specialty_id)
  WHERE status IN ('UNDER_REVIEW', 'WAITING', 'OFFERED', 'ACCEPTED');

CREATE TABLE public.mentor_capacity (
  mentor_profile_id uuid NOT NULL REFERENCES public.mentor_profiles(profile_id) ON DELETE CASCADE,
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE CASCADE,
  seats integer NOT NULL DEFAULT 0 CHECK (seats >= 0 AND seats <= 500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  PRIMARY KEY (mentor_profile_id, specialty_id)
);

ALTER TABLE public.intake_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_capacity ENABLE ROW LEVEL SECURITY;

-- No policies on purpose: both tables are reachable only through the functions below.
REVOKE ALL ON TABLE public.intake_applications FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.mentor_capacity FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.intake_applications TO service_role;
GRANT ALL ON TABLE public.mentor_capacity TO service_role;

COMMENT ON TABLE public.intake_applications IS
  'Applications to the free mentorship model. Ordered by rank_position, which the owner can move by hand; closed to anon and authenticated, reachable only through the intake functions.';
COMMENT ON TABLE public.mentor_capacity IS
  'Seats a mentor offers in one specialty. A specialty is full when the sum of its mentors'' seats equals the accepted applications.';

-- ---------------------------------------------------------------------------
-- Reading the queue
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.intake_seats_taken(p_mentor uuid, p_specialty uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT count(*)::integer
  FROM public.intake_applications a
  WHERE a.mentor_profile_id = p_mentor
    AND a.specialty_id = p_specialty
    AND a.status = 'ACCEPTED';
$$;

CREATE OR REPLACE FUNCTION app_private.intake_waiting_position(p_id uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT position
  FROM (
    SELECT a.id,
           row_number() OVER (ORDER BY a.rank_position)::integer AS position
    FROM public.intake_applications a
    WHERE a.specialty_id = (SELECT specialty_id FROM public.intake_applications WHERE id = p_id)
      AND a.status IN ('WAITING', 'OFFERED')
  ) ranked
  WHERE ranked.id = p_id;
$$;

CREATE OR REPLACE FUNCTION app_private.intake_has_free_seat(p_specialty uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.mentor_capacity c
    WHERE c.specialty_id = p_specialty
      AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
  );
$$;

-- The mentor with the most room left, so seats spread rather than stack on one mentor.
CREATE OR REPLACE FUNCTION app_private.intake_next_mentor(p_specialty uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.mentor_profile_id
  FROM public.mentor_capacity c
  WHERE c.specialty_id = p_specialty
    AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
  ORDER BY (c.seats - app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)) DESC,
           c.mentor_profile_id
  LIMIT 1;
$$;

-- ---------------------------------------------------------------------------
-- Offers: 48 hours, then the seat passes down the list
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_private.intake_offer_next(p_specialty uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next uuid;
  v_mentor uuid;
BEGIN
  IF NOT app_private.intake_has_free_seat(p_specialty) THEN
    RETURN NULL;
  END IF;

  -- "Next in line" is the next by rank, whether the row is already in the numbered list or still
  -- under review: a freed seat should not skip past someone who simply has not been decided yet.
  SELECT a.id INTO v_next
  FROM public.intake_applications a
  WHERE a.specialty_id = p_specialty AND a.status IN ('WAITING', 'UNDER_REVIEW')
  ORDER BY a.rank_position
  LIMIT 1;

  IF v_next IS NULL THEN
    RETURN NULL;
  END IF;

  v_mentor := app_private.intake_next_mentor(p_specialty);
  IF v_mentor IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.intake_applications
  SET status = 'OFFERED',
      mentor_profile_id = v_mentor,
      offered_at = now(),
      offer_expires_at = now() + interval '48 hours',
      updated_at = now()
  WHERE id = v_next;

  RETURN v_next;
END;
$$;

-- Called at the top of every read that can show an offer, so a lapsed offer never blocks the list.
CREATE OR REPLACE FUNCTION app_private.expire_intake_offers()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row record;
  v_expired integer := 0;
BEGIN
  FOR v_row IN
    SELECT id, specialty_id
    FROM public.intake_applications
    WHERE status = 'OFFERED' AND offer_expires_at <= now()
    ORDER BY rank_position
  LOOP
    UPDATE public.intake_applications
    SET status = 'EXPIRED',
        updated_at = now()
    WHERE id = v_row.id;

    v_expired := v_expired + 1;
    PERFORM app_private.intake_offer_next(v_row.specialty_id);
  END LOOP;

  RETURN v_expired;
END;
$$;

-- ---------------------------------------------------------------------------
-- The public form
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_intake_application(
  p_full_name text,
  p_email text,
  p_phone text,
  p_specialty_slug text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_specialty public.specialties%ROWTYPE;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_rank integer;
  v_status text;
  v_row public.intake_applications%ROWTYPE;
BEGIN
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'Write your full name' USING ERRCODE = 'MR006';
  END IF;
  IF position('@' IN v_email) <= 1 OR position('.' IN v_email) <= 2 THEN
    RAISE EXCEPTION 'That email address does not look right' USING ERRCODE = 'MR006';
  END IF;

  SELECT * INTO v_specialty
  FROM public.specialties
  WHERE slug = btrim(coalesce(p_specialty_slug, '')) AND is_active;

  IF v_specialty.id IS NULL THEN
    RAISE EXCEPTION 'That specialty is not open for applications' USING ERRCODE = 'MR007';
  END IF;

  SELECT coalesce(max(a.rank_position), 0) + 1 INTO v_rank
  FROM public.intake_applications a
  WHERE a.specialty_id = v_specialty.id;

  -- A specialty with no room left puts the applicant straight into the numbered list, so nobody
  -- waits in review for a seat that does not exist.
  v_status := CASE WHEN app_private.intake_has_free_seat(v_specialty.id) THEN 'UNDER_REVIEW' ELSE 'WAITING' END;

  INSERT INTO public.intake_applications (
    full_name, email, phone, specialty_id, note, status, rank_position
  ) VALUES (
    v_name, v_email, nullif(btrim(coalesce(p_phone, '')), ''), v_specialty.id,
    nullif(btrim(coalesce(p_note, '')), ''), v_status, v_rank
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'token', v_row.status_token,
    'status', v_row.status,
    'position', CASE WHEN v_row.status = 'WAITING'
                     THEN app_private.intake_waiting_position(v_row.id) ELSE NULL END,
    'specialty_ar', coalesce(v_specialty.name_ar, v_specialty.name_en),
    'specialty_en', v_specialty.name_en,
    'submitted_at', v_row.submitted_at
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'There is already a live application for this email in that specialty'
      USING ERRCODE = 'MR008';
END;
$$;

REVOKE ALL ON FUNCTION public.submit_intake_application(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_intake_application(text, text, text, text, text) TO anon, authenticated;

-- The applicant reads their own row through the token they were given. Nothing else is returned.
CREATE OR REPLACE FUNCTION public.intake_status(p_token text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.intake_applications%ROWTYPE;
  v_specialty public.specialties%ROWTYPE;
  v_position integer;
BEGIN
  PERFORM app_private.expire_intake_offers();

  SELECT * INTO v_row
  FROM public.intake_applications
  WHERE status_token = btrim(coalesce(p_token, ''));

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'That status link is not valid' USING ERRCODE = 'MR007';
  END IF;

  SELECT * INTO v_specialty FROM public.specialties WHERE id = v_row.specialty_id;

  v_position := CASE WHEN v_row.status IN ('WAITING', 'OFFERED')
                     THEN app_private.intake_waiting_position(v_row.id) ELSE NULL END;

  RETURN jsonb_build_object(
    'status', v_row.status,
    'position', v_position,
    'specialty_ar', coalesce(v_specialty.name_ar, v_specialty.name_en),
    'specialty_en', v_specialty.name_en,
    'submitted_at', v_row.submitted_at,
    'offer_expires_at', v_row.offer_expires_at,
    'decided_at', v_row.decided_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.intake_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.intake_status(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- The admin side
-- ---------------------------------------------------------------------------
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
      'full_name', a.full_name,
      'email', a.email,
      'phone', a.phone,
      'note', a.note,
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
      'rank_sort', lpad(a.rank_position::text, 9, '0')
    ) AS row
    FROM public.intake_applications a
    JOIN public.specialties s ON s.id = a.specialty_id
    LEFT JOIN public.mentor_profiles mp ON mp.profile_id = a.mentor_profile_id
    LEFT JOIN public.profiles mentor ON mentor.id = a.mentor_profile_id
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

CREATE OR REPLACE FUNCTION public.admin_list_applications()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');
  RETURN app_private.admin_list_applications();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_applications() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_applications() TO authenticated;

-- Moving a row by hand swaps it with its neighbour and keeps the order dense and unique.
CREATE OR REPLACE FUNCTION public.admin_move_application(p_id uuid, p_direction text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.intake_applications%ROWTYPE;
  v_neighbour integer;
  v_other uuid;
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  IF p_direction NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'Direction must be up or down' USING ERRCODE = 'MR009';
  END IF;

  SELECT * INTO v_row FROM public.intake_applications WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'That application does not exist' USING ERRCODE = 'MR007';
  END IF;

  IF p_direction = 'up' THEN
    SELECT a.rank_position, a.id INTO v_neighbour, v_other
    FROM public.intake_applications a
    WHERE a.specialty_id = v_row.specialty_id AND a.rank_position < v_row.rank_position
    ORDER BY a.rank_position DESC LIMIT 1;
  ELSE
    SELECT a.rank_position, a.id INTO v_neighbour, v_other
    FROM public.intake_applications a
    WHERE a.specialty_id = v_row.specialty_id AND a.rank_position > v_row.rank_position
    ORDER BY a.rank_position ASC LIMIT 1;
  END IF;

  IF v_neighbour IS NULL THEN
    RETURN app_private.admin_list_applications();
  END IF;

  -- Park the row far away first so the unique (specialty, rank) pair never collides mid-swap.
  UPDATE public.intake_applications
  SET rank_position = v_row.rank_position + 1000000, updated_at = now()
  WHERE id = v_row.id;

  UPDATE public.intake_applications
  SET rank_position = v_row.rank_position, updated_at = now()
  WHERE id = v_other;

  UPDATE public.intake_applications
  SET rank_position = v_neighbour, updated_at = now()
  WHERE id = v_row.id;

  RETURN app_private.admin_list_applications();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_move_application(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_move_application(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_mentor_capacity(p_mentor uuid, p_specialty uuid, p_seats integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM app_private.require_admin_permission('MANAGE_DOCTORS');

  IF NOT EXISTS (SELECT 1 FROM public.mentor_profiles WHERE profile_id = p_mentor) THEN
    RAISE EXCEPTION 'That mentor does not exist' USING ERRCODE = 'MR007';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.specialties WHERE id = p_specialty) THEN
    RAISE EXCEPTION 'That specialty does not exist' USING ERRCODE = 'MR007';
  END IF;
  IF p_seats < 0 OR p_seats > 500 THEN
    RAISE EXCEPTION 'Seats must be between 0 and 500' USING ERRCODE = 'MR009';
  END IF;
  IF p_seats < app_private.intake_seats_taken(p_mentor, p_specialty) THEN
    RAISE EXCEPTION 'That mentor already has % accepted applicants in this specialty',
      app_private.intake_seats_taken(p_mentor, p_specialty) USING ERRCODE = 'MR009';
  END IF;

  INSERT INTO public.mentor_capacity (mentor_profile_id, specialty_id, seats, updated_at, updated_by)
  VALUES (p_mentor, p_specialty, p_seats, now(), auth.uid())
  ON CONFLICT (mentor_profile_id, specialty_id)
  DO UPDATE SET seats = excluded.seats, updated_at = now(), updated_by = auth.uid();

  -- Raising capacity can free a seat that the waiting list has been waiting for.
  PERFORM app_private.intake_offer_next(p_specialty);

  RETURN app_private.admin_list_applications();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_capacity(uuid, uuid, integer) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_capacity(uuid, uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_decide_application(p_id uuid, p_decision text, p_mentor uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.intake_applications%ROWTYPE;
  v_mentor uuid;
  v_actor uuid := auth.uid();
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  IF p_decision NOT IN ('ACCEPT', 'DECLINE') THEN
    RAISE EXCEPTION 'Decision must be ACCEPT or DECLINE' USING ERRCODE = 'MR009';
  END IF;

  SELECT * INTO v_row FROM public.intake_applications WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'That application does not exist' USING ERRCODE = 'MR007';
  END IF;

  IF p_decision = 'DECLINE' THEN
    UPDATE public.intake_applications
    SET status = 'DECLINED', decided_at = now(), decided_by = v_actor,
        offered_at = NULL, offer_expires_at = NULL, updated_at = now()
    WHERE id = p_id;

    -- A declined applicant who held a seat frees it, and the next in line hears about it.
    IF v_row.status = 'ACCEPTED' THEN
      PERFORM app_private.intake_offer_next(v_row.specialty_id);
    END IF;

    RETURN app_private.admin_list_applications();
  END IF;

  IF v_row.status = 'ACCEPTED' THEN
    RETURN app_private.admin_list_applications();
  END IF;

  v_mentor := coalesce(p_mentor, v_row.mentor_profile_id, app_private.intake_next_mentor(v_row.specialty_id));

  IF v_mentor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.mentor_capacity c
    WHERE c.mentor_profile_id = v_mentor
      AND c.specialty_id = v_row.specialty_id
      AND c.seats > app_private.intake_seats_taken(c.mentor_profile_id, c.specialty_id)
  ) THEN
    -- Every mentor in this specialty is full: the applicant overflows into the numbered list.
    UPDATE public.intake_applications
    SET status = 'WAITING', mentor_profile_id = NULL, offered_at = NULL,
        offer_expires_at = NULL, updated_at = now()
    WHERE id = p_id;

    RETURN app_private.admin_list_applications();
  END IF;

  UPDATE public.intake_applications
  SET status = 'ACCEPTED', mentor_profile_id = v_mentor, decided_at = now(), decided_by = v_actor,
      offered_at = NULL, offer_expires_at = NULL, updated_at = now()
  WHERE id = p_id;

  RETURN app_private.admin_list_applications();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_application(uuid, text, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_decide_application(uuid, text, uuid) TO authenticated;

-- Moving a row to an exact place in one action: the owner types the position instead of tapping
-- up twenty times. Every row in the specialty is renumbered afterwards, so the order stays dense.
CREATE OR REPLACE FUNCTION public.admin_set_application_rank(p_id uuid, p_position integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.intake_applications%ROWTYPE;
  v_total integer;
  v_target integer;
  v_new uuid[];
  v_index integer := 0;
  v_each uuid;
BEGIN
  PERFORM app_private.require_admin_permission('APPROVE_REQUESTS');

  SELECT * INTO v_row FROM public.intake_applications WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'That application does not exist' USING ERRCODE = 'MR007';
  END IF;

  SELECT count(*)::integer INTO v_total
  FROM public.intake_applications WHERE specialty_id = v_row.specialty_id;

  v_target := greatest(1, least(coalesce(p_position, 1), v_total));

  -- The whole queue with the moved row lifted out, then reinserted at the target position.
  SELECT array_agg(id ORDER BY position) INTO v_new
  FROM (
    SELECT a.id,
           row_number() OVER (
             ORDER BY CASE WHEN a.id = p_id THEN v_target - 0.5 ELSE a.rank_position END
           ) AS position
    FROM public.intake_applications a
    WHERE a.specialty_id = v_row.specialty_id
  ) ordered;

  -- Park every row out of the way first so the unique (specialty, rank) pair never collides.
  UPDATE public.intake_applications
  SET rank_position = rank_position + 1000000
  WHERE specialty_id = v_row.specialty_id;

  FOREACH v_each IN ARRAY v_new LOOP
    v_index := v_index + 1;
    UPDATE public.intake_applications
    SET rank_position = v_index, updated_at = now()
    WHERE id = v_each;
  END LOOP;

  RETURN app_private.admin_list_applications();
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_application_rank(uuid, integer) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_application_rank(uuid, integer) TO authenticated;
