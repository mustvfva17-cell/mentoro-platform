-- The governorate was only ever written to Notion. The public form's row in
-- mentoro_intake_outbox carries it inside notion_properties, so every submission already
-- held it in the database, but nothing could read it without unpacking jsonb by hand.
-- A stored generated column exposes it, so place demand is a plain column read and the
-- intake function, the Notion write and the outbox path stay exactly as they were.
ALTER TABLE public.mentoro_intake_outbox
  ADD COLUMN IF NOT EXISTS governorate_ar text
  GENERATED ALWAYS AS (nullif(btrim(notion_properties -> 'المحافظة' -> 'select' ->> 'name'), '')) STORED;

COMMENT ON COLUMN public.mentoro_intake_outbox.governorate_ar IS
  'The governorate the applicant chose on the public form, read from the Notion properties the same row already carries. Null when the form had no governorate field (submissions before 2026-12-08).';

-- The applications the portal writes are the queue the admins decide on, and they carry no
-- governorate: preferred_places was only filled when a trainee picked training places. The
-- Notion rows are the same people, so their governorate fills the gap, in the code form the
-- places list already uses ('GZ' means anywhere in Giza). Rows that already carry a place are
-- left alone, and a person whose Notion rows disagree about the governorate is skipped
-- rather than guessed.
WITH from_notion(email, governorate_ar) AS (VALUES
  ('aalaaehab54@gmail.com','الدقهلية'), ('abdeenmohamed555@gmail.com','الغربية'), ('ahemedwaheed666@gmail.com','القليوبية'), ('asmaaahmed24666@gmail.com','الجيزة'), ('elbahgy121@gmail.com','المنوفية'), ('hendareda.01060@gmail.com','الدقهلية'), ('ibrahimeltanahii@gmail.com','الدقهلية'), ('ma7moudabdulsattar@gmail.com','الأقصر'), ('mariammohsenn@gmail.com','القاهرة'), ('maxhashem1973@gmail.com','القاهرة'), ('maykelmamdoh5@gmail.com','القاهرة'), ('mhdhosam4@gmail.com','الدقهلية'), ('mnoorhan82@gmail.com','كفر الشيخ'), ('mohamed.momen33699@gmail.com','الإسكندرية'), ('mohamedsalamamohamedsalama3700@gmail.com','المنوفية'), ('noranabbass57@gmail.com','كفر الشيخ'), ('nouraashraf790@gmail.com','دمياط'), ('rewanmohamedelsalhy@gamil.com','الإسكندرية'), ('salmagoda739@gmail.com','بورسعيد'), ('yousefaliabdelbasit@gmail.com','الجيزة')
), mapped AS (
  SELECT lower(n.email) AS email, tp.governorate_code
  FROM from_notion n
  JOIN public.training_places tp
    ON tp.governorate_ar = n.governorate_ar AND tp.city_code IS NULL
)
UPDATE public.intake_applications a
SET preferred_places = ARRAY[m.governorate_code]
FROM mapped m
WHERE lower(a.email) = m.email
  AND coalesce(cardinality(a.preferred_places), 0) = 0;
