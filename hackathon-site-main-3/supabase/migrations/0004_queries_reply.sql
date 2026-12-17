-- Kosmodrome 2027 backend, phase 4:
--   Add admin reply tracking & reply history to contact_messages so OC can
--   resolve and reply to participant queries directly from /admin.

alter table public.contact_messages
  add column if not exists admin_reply       text,
  add column if not exists reply_subject     text,
  add column if not exists replied_by        text,
  add column if not exists replied_at        timestamptz,
  add column if not exists reply_email_sent  boolean not null default false,
  add column if not exists reply_history     jsonb not null default '[]'::jsonb;
