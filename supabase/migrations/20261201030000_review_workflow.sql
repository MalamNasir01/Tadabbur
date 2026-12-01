-- M2: review workflow additions.

-- Reviewers can reject a draft (kept for history; never shown to the app).
alter table public.reflections drop constraint reflections_status_check;
alter table public.reflections add constraint reflections_status_check
  check (status in ('draft_ai', 'auto_checked', 'in_review', 'approved', 'published', 'rejected'));

-- Results of the automatic checks, kept apart from the content itself.
alter table public.reflections add column auto_check jsonb;
create index reflections_queue_idx on public.reflections (status, updated_at);

-- One row per drafting batch: what ran, with which model, and what it cost (§11.2).
create table public.draft_runs (
  id            bigint generated always as identity primary key,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  model_id      text not null,
  ayahs_drafted integer not null default 0,
  ayahs_flagged integer not null default 0,
  tokens_in     integer not null default 0,
  tokens_out    integer not null default 0,
  notes         text
);
alter table public.draft_runs enable row level security;  -- service role / admin API only
revoke all on public.draft_runs from anon, authenticated;

-- A user's committed actions should be readable together with the action text.
create index user_actions_user_idx on public.user_actions (user_id, status);
