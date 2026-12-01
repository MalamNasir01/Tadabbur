-- M4: revision queue (SM-2), teach log, storage buckets, consent-gated teacher access.

-- ---------------------------------------------------------------- Revision (SM-2 variant)
-- Per-ayah results of a session, written by the speech service: {"112:1": {"total": 4, "correct": 3}}
alter table public.recitation_sessions add column ayah_stats jsonb,
  add column srs_applied_at timestamptz;

-- Quality 0–5 from an ayah's accuracy in one session.
create or replace function public.srs_quality(total integer, correct integer)
returns smallint language sql immutable as $$
  select case
    when total <= 0 then 0
    when correct::numeric / total >= 1    then 5
    when correct::numeric / total >= 0.9  then 4
    when correct::numeric / total >= 0.75 then 3
    when correct::numeric / total >= 0.5  then 2
    else 1 end::smallint;
$$;

-- Apply one finished session to the user's review items. Idempotent (srs_applied_at).
-- Weak ayahs come back sooner; frequent mistakes and mutashabihat shorten the interval.
create or replace function public.apply_session_to_reviews(sid uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  s record;
  k text;
  v jsonb;
  aid integer;
  mut boolean;
  q smallint;
  it public.review_items%rowtype;
  n integer := 0;
  new_interval integer;
  new_ease real;
  new_reps integer;
  mistakes integer;
begin
  select id, user_id, ayah_stats, srs_applied_at into s from public.recitation_sessions where id = sid for update;
  if s.id is null or s.srs_applied_at is not null or s.ayah_stats is null then
    return 0;
  end if;
  for k, v in select * from jsonb_each(s.ayah_stats) loop
    select a.id, a.is_mutashabih into aid, mut from public.ayahs a where a.verse_key = k;
    continue when aid is null or coalesce((v->>'total')::int, 0) = 0;
    q := public.srs_quality((v->>'total')::int, (v->>'correct')::int);
    mistakes := (v->>'total')::int - (v->>'correct')::int;

    insert into public.review_items (user_id, unit_type, unit_id)
    values (s.user_id, 'ayah', aid) on conflict (user_id, unit_type, unit_id) do nothing;
    select * into it from public.review_items
      where user_id = s.user_id and unit_type = 'ayah' and unit_id = aid for update;

    new_ease := greatest(1.3, it.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    if q < 3 then
      new_reps := 0;
      new_interval := 1;
    else
      new_reps := it.repetitions + 1;
      new_interval := case new_reps when 1 then 1 when 2 then 6
                      else greatest(1, round(it.interval_days * new_ease)::int) end;
    end if;
    -- Weighting: ayahs you often get wrong, and look-alike ayahs, come back sooner.
    if it.mistake_weight + mistakes >= 3 then new_interval := greatest(1, round(new_interval * 0.7)::int); end if;
    if mut then new_interval := greatest(1, round(new_interval * 0.8)::int); end if;

    update public.review_items set
      ease = new_ease, repetitions = new_reps, interval_days = new_interval,
      due_at = now() + make_interval(days => new_interval), last_result = q,
      mistake_weight = it.mistake_weight * 0.8 + mistakes  -- old mistakes fade
    where id = it.id;
    n := n + 1;
  end loop;
  update public.recitation_sessions set srs_applied_at = now() where id = sid;
  return n;
end;
$$;
revoke execute on function public.apply_session_to_reviews(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- Teach log ("Teach one person")
create table public.teach_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ayah_id    integer references public.ayahs (id),
  created_at timestamptz not null default now()
);
alter table public.teach_logs enable row level security;
create policy "teach_logs: owner all" on public.teach_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.teach_logs from anon;

-- ---------------------------------------------------------------- Consents
create or replace function public.has_consent(uid uuid, kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.consents
                 where user_id = uid and type = kind and revoked_at is null);
$$;

-- Teachers see a student's submissions only while the student shares with teachers (§10).
drop policy "assignment_submissions: own or teacher" on public.assignment_submissions;
create policy "assignment_submissions: own, or teacher with consent" on public.assignment_submissions
  for select to authenticated using (
    user_id = (select auth.uid())
    or (public.has_consent(user_id, 'teacher_share')
        and exists (select 1 from public.assignments a
                    where a.id = assignment_id and public.is_circle_member(a.circle_id, 'teacher')))
  );

-- ---------------------------------------------------------------- Storage (§6)
insert into storage.buckets (id, name, public) values
  ('notes-audio', 'notes-audio', false),
  ('recordings', 'recordings', false),
  ('share-cards', 'share-cards', true)
on conflict (id) do nothing;

-- Private buckets: each user reads and writes only inside their own folder (<uid>/...).
create policy "notes-audio: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'notes-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "notes-audio: own folder write" on storage.objects for insert to authenticated
  with check (bucket_id = 'notes-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "notes-audio: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'notes-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- recordings: written only with save_audio consent (M5); same folder rule.
create policy "recordings: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "recordings: own folder write with consent" on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.has_consent((select auth.uid()), 'save_audio'));

-- ---------------------------------------------------------------- Account deletion (§5.4)
-- Deleting a user must never be blocked by rows that point at them.
alter table public.assignments drop constraint assignments_created_by_fkey,
  add constraint assignments_created_by_fkey foreign key (created_by) references auth.users (id) on delete cascade;
alter table public.reflections drop constraint reflections_created_by_fkey,
  add constraint reflections_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.reflections drop constraint reflections_reviewed_by_fkey,
  add constraint reflections_reviewed_by_fkey foreign key (reviewed_by) references auth.users (id) on delete set null;
