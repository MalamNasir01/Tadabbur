-- M1: user-owned tables (CLAUDE.md §9). Every row belongs to `auth.uid()`.
-- Circle membership, joins and assignments are written by the API (service role); the app reads.

-- ---------------------------------------------------------------- Hifz
create table public.hifz_plans (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ayah_start_id      integer not null references public.ayahs (id),
  ayah_end_id        integer not null references public.ayahs (id),
  pace_ayahs_per_day smallint not null default 3 check (pace_ayahs_per_day between 1 and 50),
  start_date         date not null default current_date,
  status             text not null default 'active' check (status in ('active', 'paused', 'done')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.recitation_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id       uuid references public.hifz_plans (id) on delete set null,
  ayah_start_id integer not null references public.ayahs (id),
  ayah_end_id   integer not null references public.ayahs (id),
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  accuracy      numeric(5, 2) check (accuracy between 0 and 100),
  model_version text,
  audio_saved   boolean not null default false,        -- only with save_audio consent (§5.4)
  audio_path    text
);

create table public.recitation_mistakes (
  id              bigint generated always as identity primary key,
  session_id      uuid not null references public.recitation_sessions (id) on delete cascade,
  word_id         integer references public.words (id),
  type            text not null check (type in ('wrong', 'skipped', 'extra', 'tashkeel', 'tajweed')),
  heard_text      text,
  expected_text   text,
  audio_offset_ms integer,
  confidence      real
);

create table public.review_items (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  unit_type      text not null check (unit_type in ('ayah', 'page')),
  unit_id        integer not null,
  ease           real not null default 2.5,
  interval_days  integer not null default 0,
  repetitions    integer not null default 0,
  due_at         timestamptz not null default now(),
  last_result    smallint,
  mistake_weight real not null default 0,
  unique (user_id, unit_type, unit_id)
);
create index review_items_due_idx on public.review_items (user_id, due_at);

-- ---------------------------------------------------------------- Actions & journal
create table public.user_actions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action_id    bigint not null references public.actions (id),
  committed_at timestamptz not null default now(),
  reminder_at  timestamptz,
  status       text not null default 'active' check (status in ('active', 'done', 'partly', 'dropped')),
  updated_at   timestamptz not null default now()
);

create table public.action_checkins (
  id             uuid primary key default gen_random_uuid(),
  user_action_id uuid not null references public.user_actions (id) on delete cascade,
  result         text not null check (result in ('yes', 'partly', 'not_yet')),
  note           text check (char_length(note) <= 2000),
  created_at     timestamptz not null default now()
);

create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ayah_id    integer references public.ayahs (id),
  text       text check (char_length(text) <= 10000),
  audio_path text,
  transcript text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bookmarks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ayah_id    integer not null references public.ayahs (id),
  created_at timestamptz not null default now(),
  unique (user_id, ayah_id)
);

-- ---------------------------------------------------------------- Circles
create table public.circles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  invite_code text not null unique,
  created_by  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  role      text not null default 'member' check (role in ('member', 'teacher', 'parent')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create or replace function public.is_circle_member(circle uuid, wanted_role text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = circle and user_id = (select auth.uid())
      and (wanted_role is null or role = wanted_role)
  );
$$;

create table public.circle_posts (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ayah_id    integer references public.ayahs (id),
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table public.assignments (
  id            uuid primary key default gen_random_uuid(),
  circle_id     uuid not null references public.circles (id) on delete cascade,
  created_by    uuid not null references auth.users (id),
  title         text not null,
  ayah_start_id integer not null references public.ayahs (id),
  ayah_end_id   integer not null references public.ayahs (id),
  due_at        timestamptz,
  created_at    timestamptz not null default now()
);

create table public.assignment_submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id    uuid references public.recitation_sessions (id) on delete set null,
  submitted_at  timestamptz not null default now(),
  unique (assignment_id, user_id)
);

-- ---------------------------------------------------------------- Consents, reports, logs
create table public.consents (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type       text not null
    check (type in ('save_audio', 'donate_audio', 'teacher_share', 'parent', 'analytics')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index consents_user_idx on public.consents (user_id, type);

create table public.content_reports (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid default auth.uid() references auth.users (id) on delete set null,
  reflection_id bigint references public.reflections (id) on delete cascade,
  reason        text not null check (reason in ('inaccurate', 'source', 'offensive', 'other')),
  details       text check (char_length(details) <= 2000),
  status        text not null default 'open' check (status in ('open', 'reviewing', 'closed')),
  created_at    timestamptz not null default now()
);

-- No user_id on purpose: questions are logged anonymously (§11.2).
create table public.ask_logs (
  id                bigint generated always as identity primary key,
  ayah_id           integer references public.ayahs (id),
  question_hash     text not null,
  question_redacted text,
  answered          boolean not null,
  refused_reason    text,
  created_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------- updated_at triggers
create trigger hifz_plans_set_updated_at before update on public.hifz_plans
  for each row execute function public.set_updated_at();
create trigger user_actions_set_updated_at before update on public.user_actions
  for each row execute function public.set_updated_at();
create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  -- Simple owner-only tables: full CRUD on your own rows, nothing on anyone else's.
  foreach t in array array['hifz_plans', 'recitation_sessions', 'review_items', 'user_actions',
                           'notes', 'bookmarks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: owner all" on public.%1$I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

alter table public.recitation_mistakes enable row level security;
create policy "recitation_mistakes: via own session" on public.recitation_mistakes
  for select to authenticated using (
    exists (select 1 from public.recitation_sessions s
            where s.id = session_id and s.user_id = (select auth.uid()))
  );

alter table public.action_checkins enable row level security;
create policy "action_checkins: via own action" on public.action_checkins
  for all to authenticated
  using (exists (select 1 from public.user_actions ua
                 where ua.id = user_action_id and ua.user_id = (select auth.uid())))
  with check (exists (select 1 from public.user_actions ua
                      where ua.id = user_action_id and ua.user_id = (select auth.uid())));

alter table public.consents enable row level security;
create policy "consents: owner read" on public.consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "consents: owner grant" on public.consents
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "consents: owner revoke" on public.consents
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.content_reports enable row level security;
create policy "content_reports: file own" on public.content_reports
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "content_reports: read own" on public.content_reports
  for select to authenticated using (user_id = (select auth.uid()));

alter table public.ask_logs enable row level security;  -- no client policies: API/admin only

alter table public.circles enable row level security;
create policy "circles: members read" on public.circles
  for select to authenticated using (public.is_circle_member(id));

alter table public.circle_members enable row level security;
create policy "circle_members: members read" on public.circle_members
  for select to authenticated using (public.is_circle_member(circle_id));

alter table public.circle_posts enable row level security;
create policy "circle_posts: members read" on public.circle_posts
  for select to authenticated using (public.is_circle_member(circle_id));
create policy "circle_posts: members write own" on public.circle_posts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_circle_member(circle_id));
create policy "circle_posts: delete own" on public.circle_posts
  for delete to authenticated using (user_id = (select auth.uid()));

alter table public.assignments enable row level security;
create policy "assignments: members read" on public.assignments
  for select to authenticated using (public.is_circle_member(circle_id));

alter table public.assignment_submissions enable row level security;
create policy "assignment_submissions: own or teacher" on public.assignment_submissions
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (select 1 from public.assignments a
               where a.id = assignment_id and public.is_circle_member(a.circle_id, 'teacher'))
  );
create policy "assignment_submissions: submit own" on public.assignment_submissions
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on public.recitation_mistakes, public.action_checkins, public.consents,
  public.content_reports, public.ask_logs, public.circles, public.circle_members,
  public.circle_posts, public.assignments, public.assignment_submissions from anon;
revoke insert, update, delete on public.circles, public.circle_members, public.assignments,
  public.recitation_mistakes, public.ask_logs from authenticated;
