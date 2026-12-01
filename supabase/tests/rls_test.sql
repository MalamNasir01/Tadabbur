-- pgTAP tests, run with `supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- 1. Guard: every table in the public schema has RLS enabled.
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every public table has row level security enabled'
);

-- Two users; the trigger creates their profiles.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- 2-4. As user A: sees only A's profile, cannot read or change B's.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select results_eq(
  $$ select id::text from public.profiles $$,
  $$ values ('00000000-0000-0000-0000-00000000000a') $$,
  'user A sees only their own profile'
);
select is_empty(
  $$ select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000b' $$,
  'user A cannot read user B''s profile'
);
update public.profiles set display_name = 'hacked' where id = '00000000-0000-0000-0000-00000000000b';
reset role;
select is(
  (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  null,
  'user A cannot update user B''s profile'
);

-- 5. Anonymous (not signed in) role sees nothing.
set local role anon;
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');
reset role;

select * from finish();
rollback;
