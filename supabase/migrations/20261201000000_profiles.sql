-- M0: extensions, shared helpers and the first user-owned table (profiles) with RLS.
-- The full schema (CLAUDE.md §9) lands in M1.

create extension if not exists vector with schema extensions;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text check (char_length(display_name) <= 80),
  locale        text not null default 'en' check (locale in ('en', 'ha', 'ar')),
  goal          text check (goal in ('understand', 'memorise', 'both')),
  daily_minutes smallint check (daily_minutes in (5, 10, 20)),
  reminder_time time,
  timezone      text not null default 'Africa/Lagos',
  riwayah       text not null default 'hafs',
  is_minor      boolean not null default false,
  kid_mode      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

-- Users see and edit only their own profile. Deletion goes through the API (DELETE /v1/me).
create policy "profiles: owner can read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: owner can insert" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles: owner can update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.profiles from anon;

-- Create a profile row automatically for every new auth user (including anonymous users).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
