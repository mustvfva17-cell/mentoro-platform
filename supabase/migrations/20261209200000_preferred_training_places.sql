-- Where an applicant wants to train ------------------------------------------------------------
-- He asked for a place field on the application, and more than one. A flat governorate list is too
-- coarse for how he places people: الغربية on its own does not say المحلة or طنطا, and those are
-- different commutes. So the frame is two levels — a governorate (meaning anywhere inside it) or a
-- city inside it — and an application can carry several of either.
--
-- The picks are stored as codes, never as free text:
--   'GH'         the whole governorate (anywhere in الغربية)
--   'GH:MAHALLA' a specific city inside it
-- A trigger checks every code against the reference table, so a rename in the list can never leave
-- an application holding a place that no longer exists.
--
-- Nothing is backfilled and nothing is required: the 32 applicants already waiting keep an empty
-- answer, which the admin surfaces as a gap to fill, not as a refusal.

CREATE TABLE public.training_places (
  governorate_code text NOT NULL,
  governorate_ar text NOT NULL,
  city_code text,
  city_ar text,
  sort_order integer NOT NULL DEFAULT 0
);

-- One row per governorate and one per city. A plain primary key would force city_code NOT NULL,
-- which would leave no way to say "anywhere in this governorate", so the key is a unique index
-- over the city code coalesced to empty.
CREATE UNIQUE INDEX training_places_key
  ON public.training_places (governorate_code, coalesce(city_code, ''));

COMMENT ON TABLE public.training_places IS
  'Reference list of where an applicant may train: one row per governorate (city_code NULL, meaning anywhere in it) and one row per major city inside it. Read-only to clients; maintained by migration.';

ALTER TABLE public.training_places ENABLE ROW LEVEL SECURITY;

CREATE POLICY training_places_read ON public.training_places
  FOR SELECT TO authenticated, anon USING (true);

INSERT INTO public.training_places (governorate_code, governorate_ar, city_code, city_ar, sort_order) VALUES
  -- governorate rows (whole governorate)
  ('C','القاهرة',NULL,NULL,10), ('GZ','الجيزة',NULL,NULL,20), ('ALX','الإسكندرية',NULL,NULL,30),
  ('DK','الدقهلية',NULL,NULL,40), ('GH','الغربية',NULL,NULL,50), ('MNF','المنوفية',NULL,NULL,60),
  ('SHR','الشرقية',NULL,NULL,70), ('KB','القليوبية',NULL,NULL,80), ('BH','البحيرة',NULL,NULL,90),
  ('KFS','كفر الشيخ',NULL,NULL,100), ('DMY','دمياط',NULL,NULL,110), ('PTS','بورسعيد',NULL,NULL,120),
  ('IS','الإسماعيلية',NULL,NULL,130), ('SUZ','السويس',NULL,NULL,140), ('BNS','بني سويف',NULL,NULL,150),
  ('FYM','الفيوم',NULL,NULL,160), ('MN','المنيا',NULL,NULL,170), ('AST','أسيوط',NULL,NULL,180),
  ('SHG','سوهاج',NULL,NULL,190), ('KN','قنا',NULL,NULL,200), ('LX','الأقصر',NULL,NULL,210),
  ('ASN','أسوان',NULL,NULL,220), ('BA','البحر الأحمر',NULL,NULL,230), ('WAD','الوادي الجديد',NULL,NULL,240),
  ('MT','مطروح',NULL,NULL,250), ('SIN','شمال سيناء',NULL,NULL,260), ('JS','جنوب سيناء',NULL,NULL,270),
  -- cities inside them
  ('C','القاهرة','NASR','مدينة نصر',11), ('C','القاهرة','MAADI','المعادي',12),
  ('C','القاهرة','HELWAN','حلوان',13), ('C','القاهرة','MASRGDIDA','مصر الجديدة',14),
  ('C','القاهرة','SHUBRA','شبرا',15), ('C','القاهرة','NEWCAIRO','القاهرة الجديدة',16),
  ('GZ','الجيزة','OCT6','6 أكتوبر',21), ('GZ','الجيزة','SHEIKHZA','الشيخ زايد',22),
  ('GZ','الجيزة','HAWAMDIA','الحوامدية',23), ('GZ','الجيزة','BADRASHAIN','البدرشين',24),
  ('ALX','الإسكندرية','BORG','برج العرب',31), ('ALX','الإسكندرية','AMREYA','العامرية',32),
  ('DK','الدقهلية','MANSOURA','المنصورة',41), ('DK','الدقهلية','MITGHAMR','ميت غمر',42),
  ('DK','الدقهلية','TALKHA','طلخا',43), ('DK','الدقهلية','DEKERNES','دكرنس',44),
  ('DK','الدقهلية','BELQAS','بلقاس',45),
  ('GH','الغربية','MAHALLA','المحلة الكبرى',51), ('GH','الغربية','TANTA','طنطا',52),
  ('GH','الغربية','KAFRZAYAT','كفر الزيات',53), ('GH','الغربية','ZEFTA','زفتى',54),
  ('GH','الغربية','SAMANNOUD','سمنود',55), ('GH','الغربية','BASYOUN','بسيون',56),
  ('MNF','المنوفية','SHEBIN','شبين الكوم',61), ('MNF','المنوفية','MENOUF','منوف',62),
  ('MNF','المنوفية','ASHMOUN','أشمون',63), ('MNF','المنوفية','QUESNA','قويسنا',64),
  ('MNF','المنوفية','SADAT','السادات',65),
  ('SHR','الشرقية','ZAGAZIG','الزقازيق',71), ('SHR','الشرقية','BELBEIS','بلبيس',72),
  ('SHR','الشرقية','MINYAQAMH','منيا القمح',73), ('SHR','الشرقية','ASHER','العاشر من رمضان',74),
  ('SHR','الشرقية','ABUHAMMAD','أبو حماد',75),
  ('KB','القليوبية','BANHA','بنها',81), ('KB','القليوبية','SHIBINQANATER','شبين القناطر',82),
  ('KB','القليوبية','QALYUB','قليوب',83), ('KB','القليوبية','KHANKA','الخانكة',84),
  ('BH','البحيرة','DAMANHOUR','دمنهور',91), ('BH','البحيرة','KAFRDAWWAR','كفر الدوار',92),
  ('BH','البحيرة','RASHID','رشيد',93), ('BH','البحيرة','ITAY','إيتاي البارود',94),
  ('KFS','كفر الشيخ','KAFRSHEIKH','كفر الشيخ',101), ('KFS','كفر الشيخ','DESOUK','دسوق',102),
  ('KFS','كفر الشيخ','FUWA','فوه',103), ('KFS','كفر الشيخ','BALTIM','بلطيم',104),
  ('DMY','دمياط','DAMIETTA','دمياط',111), ('DMY','دمياط','RASELBAR','رأس البر',112),
  ('DMY','دمياط','FARASKOUR','فارسكور',113),
  ('IS','الإسماعيلية','ISMAILIA','الإسماعيلية',131), ('IS','الإسماعيلية','FAYED','فايد',132),
  ('IS','الإسماعيلية','QANTARA','القنطرة',133),
  ('BNS','بني سويف','BENISUEF','بني سويف',151), ('BNS','بني سويف','WASIT','الواسطى',152),
  ('BNS','بني سويف','NASSER','ناصر',153),
  ('FYM','الفيوم','FAYOUM','الفيوم',161), ('FYM','الفيوم','SENOURS','سنورس',162),
  ('FYM','الفيوم','ITSA','إطسا',163),
  ('MN','المنيا','MINYA','المنيا',171), ('MN','المنيا','MALLAWI','ملوي',172),
  ('MN','المنيا','SAMALOUT','سمالوط',173), ('MN','المنيا','BENIMAZAR','بني مزار',174),
  ('AST','أسيوط','ASYUT','أسيوط',181), ('AST','أسيوط','ABNOUB','أبنوب',182),
  ('AST','أسيوط','DAIROUT','ديروط',183), ('AST','أسيوط','MANFALOUT','منفلوط',184),
  ('SHG','سوهاج','SOHAG','سوهاج',191), ('SHG','سوهاج','TAHTA','طهطا',192),
  ('SHG','سوهاج','GIRGA','جرجا',193), ('SHG','سوهاج','AKHMIM','أخميم',194),
  ('KN','قنا','QENA','قنا',201), ('KN','قنا','NAGAAHAMMADI','نجع حمادي',202),
  ('KN','قنا','QIFT','قفط',203),
  ('LX','الأقصر','LUXOR','الأقصر',211), ('LX','الأقصر','ESNA','إسنا',212),
  ('LX','الأقصر','ARMANT','أرمنت',213),
  ('ASN','أسوان','ASWAN','أسوان',221), ('ASN','أسوان','KOMOMBO','كوم أمبو',222),
  ('ASN','أسوان','EDFU','إدفو',223),
  ('BA','البحر الأحمر','HURGHADA','الغردقة',231), ('BA','البحر الأحمر','SAFAGA','سفاجا',232),
  ('BA','البحر الأحمر','QUSEIR','القصير',233), ('BA','البحر الأحمر','MARSAALAM','مرسى علم',234),
  ('WAD','الوادي الجديد','KHARGA','الخارجة',241), ('WAD','الوادي الجديد','DAKHLA','الداخلة',242),
  ('WAD','الوادي الجديد','FARAFRA','الفرافرة',243),
  ('MT','مطروح','MARSA MATRUH','مرسى مطروح',251), ('MT','مطروح','HAMMAM','الحمام',252),
  ('MT','مطروح','SIWA','سيوة',253),
  ('SIN','شمال سيناء','ARISH','العريش',261), ('SIN','شمال سيناء','BIRABED','بئر العبد',262),
  ('SIN','شمال سيناء','SHEIKHZOWAID','الشيخ زويد',263),
  ('JS','جنوب سيناء','SHARMSHEIKH','شرم الشيخ',271), ('JS','جنوب سيناء','DAHAB','دهب',272),
  ('JS','جنوب سيناء','NWEIBA','نويبع',273), ('JS','جنوب سيناء','TOUR','الطور',274);

ALTER TABLE public.intake_applications
  ADD COLUMN preferred_places text[] NOT NULL DEFAULT '{}'::text[];

COMMENT ON COLUMN public.intake_applications.preferred_places IS
  'Codes from public.training_places: a governorate code means anywhere in it, governorate:city means that city. Empty means the applicant has not said yet; it is a gap to fill, never a refusal.';

-- Validation: every code must name a place in the list, and a person will not be placed in more
-- than eight places, so the array stays something a reviewer can read at a glance.
CREATE OR REPLACE FUNCTION app_private.validate_preferred_places()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_bad text;
BEGIN
  IF NEW.preferred_places IS NULL OR cardinality(NEW.preferred_places) = 0 THEN
    RETURN NEW;
  END IF;
  IF cardinality(NEW.preferred_places) > 8 THEN
    RAISE EXCEPTION 'Pick at most eight places' USING ERRCODE = 'MR013';
  END IF;
  IF cardinality(NEW.preferred_places) <> cardinality(ARRAY(SELECT DISTINCT unnest(NEW.preferred_places))) THEN
    RAISE EXCEPTION 'The same place was picked twice' USING ERRCODE = 'MR013';
  END IF;
  SELECT p INTO v_bad
  FROM unnest(NEW.preferred_places) AS p
  WHERE NOT EXISTS (
    SELECT 1 FROM public.training_places t
    WHERE (position(':' in p) = 0 AND t.governorate_code = p AND t.city_code IS NULL)
       OR (position(':' in p) > 0 AND t.governorate_code = split_part(p, ':', 1) AND t.city_code = split_part(p, ':', 2))
  )
  LIMIT 1;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'That place is not on the list' USING ERRCODE = 'MR013';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER intake_applications_places_valid
  BEFORE INSERT OR UPDATE OF preferred_places ON public.intake_applications
  FOR EACH ROW EXECUTE FUNCTION app_private.validate_preferred_places();

-- The applicant sets or changes their picks on their own live application. Separate from the
-- request function so the picks can be filled in later without asking again, and so the request
-- path keeps its exact shape for the applicants already in the queue.
CREATE OR REPLACE FUNCTION public.set_my_preferred_places(
  p_application_id uuid,
  p_places text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.intake_applications%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'MR001';
  END IF;
  SELECT * INTO v_row FROM public.intake_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND OR v_row.profile_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'That application is not yours' USING ERRCODE = 'MR003';
  END IF;
  IF v_row.status NOT IN ('UNDER_REVIEW', 'WAITING', 'OFFERED') THEN
    RAISE EXCEPTION 'This application is closed; the places can no longer be changed' USING ERRCODE = 'MR014';
  END IF;
  UPDATE public.intake_applications
     SET preferred_places = coalesce(p_places, '{}'::text[])
   WHERE id = p_application_id
   RETURNING * INTO v_row;
  RETURN jsonb_build_object(
    'id', v_row.id,
    'preferred_places', to_jsonb(v_row.preferred_places)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_my_preferred_places(uuid, text[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.set_my_preferred_places(uuid, text[]) TO authenticated;

-- The reviewer reads the picks with the rest of the application. admin_list_applications gains the
-- field so the row card and the account file both get it from the payload they already load.
CREATE OR REPLACE FUNCTION public.training_places_for(p_codes text[])
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(
           CASE WHEN position(':' in c) = 0
                THEN (SELECT t.governorate_ar FROM public.training_places t
                       WHERE t.governorate_code = c AND t.city_code IS NULL)
                ELSE (SELECT t.city_ar || ' — ' || t.governorate_ar FROM public.training_places t
                       WHERE t.governorate_code = split_part(c, ':', 1) AND t.city_code = split_part(c, ':', 2))
           END ORDER BY c), '{}'::text[])
  FROM unnest(coalesce(p_codes, '{}'::text[])) AS c;
$$;

GRANT EXECUTE ON FUNCTION public.training_places_for(text[]) TO authenticated;
