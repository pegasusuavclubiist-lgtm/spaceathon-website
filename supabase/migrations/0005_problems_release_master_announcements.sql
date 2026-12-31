-- Kosmodrome 2027 backend, phase 5:
--   1. AES-256-GCM encryption metadata & problem_group allotment support on problem_files
--   2. Per-team random problem allotment tracking on teams
--   (Live problem release state and Home Page announcements live in site_content.)

alter table public.problem_files
  add column if not exists encrypted      boolean not null default false,
  add column if not exists enc_iv         text,
  add column if not exists enc_tag        text,
  add column if not exists problem_group  text,
  add column if not exists description    text;

alter table public.teams
  add column if not exists allotted_problem_group  text,
  add column if not exists allotted_at             timestamptz;

create index if not exists idx_problem_files_group
  on public.problem_files (track, problem_group, active);
