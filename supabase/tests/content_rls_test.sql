-- pgTAP: published-only content and user-data isolation for the M1 schema.
-- Self-contained: creates its own test rows inside a transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into public.surahs (number, name_arabic, name_simple, name_translated, revelation_place, ayah_count)
values (1, 'الفاتحة', 'Al-Fatihah', 'The Opener', 'makkah', 7) on conflict do nothing;
insert into public.ayahs (id, surah, ayah, verse_key, text_uthmani, juz)
values (900001, 1, 900, 'test:1', 'test', 1);
insert into public.sources (type, name, attribution_text) values ('tafsir', 'test source', 'test');
insert into public.passages (source_id, ayah_start_id, ayah_end_id, language, text)
select id, 900001, 900001, 'en', 'licensed passage text' from public.sources where name = 'test source';
insert into public.reflections (ayah_id, language, layer, status, body_json) values
  (900001, 'en', 'meaning', 'published', '{"t":"published"}'),
  (900001, 'en', 'lessons', 'in_review', '{"t":"in_review"}'),
  (900001, 'en', 'context', 'draft_ai', '{"t":"draft"}');
insert into public.videos (youtube_id, channel_id, title, ayah_start_id, ayah_end_id, permission_status)
values ('granted1', 'c', 'ok', 900001, 900001, 'granted'),
       ('pending1', 'c', 'no', 900001, 900001, 'pending');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a1@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'b1@test.local');
insert into public.bookmarks (user_id, ayah_id) values
  ('00000000-0000-0000-0000-0000000000a1', 900001),
  ('00000000-0000-0000-0000-0000000000b1', 900001);
insert into public.circles (id, name, invite_code, created_by)
values ('00000000-0000-0000-0000-00000000c1c1', 'B circle', 'TESTCODE',
        '00000000-0000-0000-0000-0000000000b1');
insert into public.circle_members (circle_id, user_id, role)
values ('00000000-0000-0000-0000-00000000c1c1', '00000000-0000-0000-0000-0000000000b1', 'teacher');
insert into public.ask_logs (ayah_id, question_hash, answered) values (900001, 'h', true);

-- ---------------------------------------------------------------- anon (not signed in)
set local role anon;
select results_eq(
  $$ select body_json->>'t' from public.reflections where ayah_id = 900001 $$,
  $$ values ('published') $$,
  'anon sees only published reflections'
);
select is_empty($$ select 1 from public.passages $$, 'anon cannot read raw source passages');
select results_eq(
  $$ select youtube_id from public.videos where ayah_start_id = 900001 $$,
  $$ values ('granted1') $$,
  'anon sees only permitted videos'
);
select ok((select count(*) > 0 from public.ayahs where id = 900001), 'anon can read Quran text');
select throws_ok($$ insert into public.ayahs (id, surah, ayah, verse_key, text_uthmani, juz)
                    values (900002, 1, 901, 'test:2', 'x', 1) $$,
                 '42501', null, 'anon cannot write Quran text');
select throws_ok($$ select * from public.bookmarks $$, '42501', null, 'anon cannot read bookmarks');
reset role;

-- ---------------------------------------------------------------- user A
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select results_eq(
  $$ select user_id::text from public.bookmarks $$,
  $$ values ('00000000-0000-0000-0000-0000000000a1') $$,
  'user A sees only their own bookmarks'
);
select throws_ok(
  $$ insert into public.bookmarks (user_id, ayah_id)
     values ('00000000-0000-0000-0000-0000000000b1', 900001) $$,
  '42501', null, 'user A cannot create a bookmark as user B'
);
select is_empty($$ select 1 from public.circles $$, 'non-member cannot see a circle');
select is_empty($$ select 1 from public.ask_logs $$, 'users cannot read ask logs');
select results_eq(
  $$ select count(*)::int from public.reflections where ayah_id = 900001 $$,
  $$ values (1) $$,
  'signed-in users also see only published reflections'
);
reset role;

-- ---------------------------------------------------------------- reviewer role
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'reviewer');
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select results_eq(
  $$ select count(*)::int from public.reflections where ayah_id = 900001 $$,
  $$ values (3) $$,
  'reviewers can see drafts for review'
);
reset role;

select * from finish();
rollback;
