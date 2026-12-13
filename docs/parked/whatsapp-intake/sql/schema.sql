-- Mentoro WhatsApp intake: send log + opt-outs.
-- Run in the same Supabase project as mentoro_intake_outbox.

create table if not exists public.mentoro_whatsapp_sends (
  id uuid primary key default gen_random_uuid(),
  intake_id text not null unique,              -- id from mentoro_intake_outbox
  notion_page_id text,
  phone_e164 text not null,
  template_name text not null,
  template_lang text not null default 'ar',
  status text not null default 'sending'
    check (status in ('sending', 'sent', 'failed', 'skipped')),
  wa_message_id text,
  error_code text,
  error_message text,
  attempts int not null default 1,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists mentoro_whatsapp_sends_phone_idx
  on public.mentoro_whatsapp_sends (phone_e164, status);
create index if not exists mentoro_whatsapp_sends_created_idx
  on public.mentoro_whatsapp_sends (created_at desc);

create table if not exists public.mentoro_whatsapp_optouts (
  phone_e164 text primary key,
  reason text,
  created_at timestamptz not null default now()
);

-- RLS: service role only. No public read/write.
alter table public.mentoro_whatsapp_sends enable row level security;
alter table public.mentoro_whatsapp_optouts enable row level security;

-- What is still waiting for a message.
-- ADJUST the outbox column names below to match the real table:
--   select column_name, data_type from information_schema.columns
--   where table_name = 'mentoro_intake_outbox' order by ordinal_position;
create or replace view public.mentoro_whatsapp_queue as
select o.id::text        as intake_id,
       o.full_name,
       o.phone,
       coalesce(o.lang, 'ar') as lang,
       o.notion_page_id,
       o.created_at
from public.mentoro_intake_outbox o
left join public.mentoro_whatsapp_sends s on s.intake_id = o.id::text
where s.id is null
  and o.created_at > now() - interval '30 days'
order by o.created_at
limit 200;

-- Inbound message ids, so a webhook retry never sends a second reply.
create table if not exists public.mentoro_whatsapp_inbound (
  wa_message_id text primary key,
  phone_e164 text not null,
  received_at timestamptz not null default now()
);
alter table public.mentoro_whatsapp_inbound enable row level security;
