# Parked: WhatsApp intake replies

Nothing in this folder runs in the product. It is not imported by the portal, not deployed,
not scheduled and holds no credentials. It is kept so the work is not lost while the owner
decides whether to pay for Meta's WhatsApp Cloud API.

Why it is parked: sending automatically from 01221132168 needs a Meta business account with
a card on it, roughly 0.19 EGP per utility message. The number also has to leave the WhatsApp
app unless a paid provider with coexistence is used. The free official route is the 1,000
monthly service messages, which only apply once the applicant has written first, which is why
the public site's success panel now carries a WhatsApp button to that number.

## What each file is

- `src/render.mjs` - phone normalisation for Egyptian numbers to E.164, the first-name rule,
  the Arabic and English message bodies, and the `wa.me` link builder.
- `src/dry-run.mjs` - reads a JSON array of applications and writes what would be sent and
  what would be skipped (invalid number, duplicate number, opt-out). Sends nothing.
  `node src/dry-run.mjs applicants.json out/`
- `sql/schema.sql` - tables `mentoro_whatsapp_sends`, `mentoro_whatsapp_optouts`,
  `mentoro_whatsapp_inbound` and the view `mentoro_whatsapp_queue`.
- `template/mentoro_application_received.json` and `_en.json` - the Meta message template
  payloads, UTILITY category, one `{{1}}` body variable (the first name).
- `site/consent-snippet.html` - the opt-in checkbox for the public form, plus the i18n strings
  and the consent fields to store with a submission.

## The outbox check, done 2026-12-12 against mentoro-prod

`sql/schema.sql` was written before the real `public.mentoro_intake_outbox` was inspected, and
its view will not create as written. The live columns are:

```
id uuid, created_at timestamptz, notion_properties jsonb, state text, attempts integer,
retry_after timestamptz, claimed_at timestamptz, notion_page_id uuid, last_error text,
governorate_ar text        -- stored generated column, added 2026-12-12
```

`o.full_name`, `o.phone` and `o.lang` do not exist. The submission's fields live inside
`notion_properties`. The rest of the file is fine as written; only the view needs this:

```sql
create or replace view public.mentoro_whatsapp_queue as
select o.id::text as intake_id,
       coalesce(o.notion_properties -> 'الاسم' -> 'title' -> 0 -> 'text' ->> 'content', '') as full_name,
       coalesce(o.notion_properties -> 'الموبايل' ->> 'phone_number', '') as phone,
       coalesce(o.notion_properties -> 'اللغة' -> 'select' ->> 'name', 'ar') as lang,
       o.notion_page_id::text as notion_page_id,
       o.created_at
from public.mentoro_intake_outbox o
left join public.mentoro_whatsapp_sends s on s.intake_id = o.id::text
where s.id is null
  and o.state = 'synced'
  and o.created_at > now() - interval '30 days'
order by o.created_at
limit 200;
```

`state = 'synced'` matters: a row that has not reached Notion yet is not an application the
owner has seen, and the queue should not message ahead of it.

The schema file here is left exactly as delivered; the corrected view above is the version to
run when the work is unparked.
