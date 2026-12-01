-- pgTAP: SM-2 revision, consent-gated teacher access, private storage folders, teach log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Guard: account deletion (§5.4) can never be blocked by a row that points at the user.
select is_empty(
  $$ select c.conrelid::regclass::text || '.' || c.conname from pg_constraint c
     where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype not in ('c', 'n') $$,
  'every foreign key to auth.users cascades or sets null'
);

insert into public.surahs (number, name_arabic, name_simple, name_translated, revelation_place, ayah_count)
values (1, 'الفاتحة', 'Al-Fatihah', 'The Opener', 'makkah', 7) on conflict do nothing;
insert into public.ayahs (id, surah, ayah, verse_key, text_uthmani, juz, is_mutashabih) values
  (910001, 1, 901, 't:1', 'x', 1, false), (910002, 1, 902, 't:2', 'x', 1, true);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'student@t.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'teacher@t.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'other@t.local');

-- ---------------------------------------------------------------- SM-2
insert into public.recitation_sessions (id, user_id, ayah_start_id, ayah_end_id, ayah_stats) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000000c1', 910001, 910002,
   '{"t:1": {"total": 4, "correct": 4}, "t:2": {"total": 4, "correct": 1}}');
select is(public.apply_session_to_reviews('00000000-0000-0000-0000-00000000a001'), 2, 'session applied to 2 ayahs');
select is(public.apply_session_to_reviews('00000000-0000-0000-0000-00000000a001'), 0, 'applying twice does nothing');
select is((select last_result from public.review_items where unit_id = 910001)::int, 5, 'perfect ayah gets quality 5');
select ok((select due_at < now() + interval '2 days' and repetitions = 0 from public.review_items where unit_id = 910002),
          'weak ayah is due again tomorrow and restarts');
select ok((select mistake_weight >= 3 from public.review_items where unit_id = 910002), 'mistakes are weighted');

-- ---------------------------------------------------------------- Teacher sees submissions only with consent
insert into public.circles (id, name, invite_code, created_by) values
  ('00000000-0000-0000-0000-00000000c1c2', 'Class', 'CLASS1', '00000000-0000-0000-0000-0000000000c2');
insert into public.circle_members (circle_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000c1c2', '00000000-0000-0000-0000-0000000000c2', 'teacher'),
  ('00000000-0000-0000-0000-00000000c1c2', '00000000-0000-0000-0000-0000000000c1', 'member');
insert into public.assignments (id, circle_id, created_by, title, ayah_start_id, ayah_end_id) values
  ('00000000-0000-0000-0000-00000000a551', '00000000-0000-0000-0000-00000000c1c2',
   '00000000-0000-0000-0000-0000000000c2', 'Memorise', 910001, 910002);
insert into public.assignment_submissions (assignment_id, user_id, session_id) values
  ('00000000-0000-0000-0000-00000000a551', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-00000000a001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select is_empty($$ select 1 from public.assignment_submissions $$, 'teacher cannot see a submission without consent');
reset role;
insert into public.consents (user_id, type) values ('00000000-0000-0000-0000-0000000000c1', 'teacher_share');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select results_eq($$ select count(*)::int from public.assignment_submissions $$, $$ values (1) $$,
                  'teacher sees it once the student shares');
reset role;

-- ---------------------------------------------------------------- Storage folders + teach log
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values
     ('notes-audio', '00000000-0000-0000-0000-0000000000c1/note.m4a', '00000000-0000-0000-0000-0000000000c3') $$,
  '42501', null, 'a user cannot write into someone else''s notes folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values
     ('recordings', '00000000-0000-0000-0000-0000000000c3/r.wav', '00000000-0000-0000-0000-0000000000c3') $$,
  '42501', null, 'recordings need save_audio consent');
insert into public.teach_logs (ayah_id) values (910001);
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is_empty($$ select 1 from public.teach_logs $$, 'teach logs are private');
reset role;

-- Kid mode, enforced by the database
update public.profiles set kid_mode = true where id = '00000000-0000-0000-0000-0000000000c1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.circle_posts (circle_id, user_id, body)
     values ('00000000-0000-0000-0000-00000000c1c2', '00000000-0000-0000-0000-0000000000c1', 'hi') $$,
  '42501', null, 'a kid-mode account cannot post in a circle');
select throws_ok(
  $$ insert into public.consents (user_id, type) values ('00000000-0000-0000-0000-0000000000c1', 'donate_audio') $$,
  '42501', null, 'a kid-mode account cannot donate recordings');
reset role;

select * from finish();
rollback;
