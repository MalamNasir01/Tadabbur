-- Local-only. SAMPLE passages for the drafting pipeline (product owner's choice: no tafsir until
-- licensed). Each passage is the ayah's own published translation, copied at seed time from the
-- git-ignored launch-scope data, plus the surah's revelation place. Drafts made from these are
-- always is_sample = true. In production, drafting refuses SAMPLE sources (allow_sample_sources).

insert into public.sources (type, name, licence_status, attribution_text, url) values
  ('translation', 'SAMPLE passages (dev only)', 'pending',
   'Sample passages for development: Saheeh International translation via Quran Foundation',
   'https://quran.foundation')
on conflict (name) do nothing;

insert into public.passages (source_id, ayah_start_id, ayah_end_id, language, text, ref)
select s.id, a.id, a.id, 'en',
       'Translation of ' || a.verse_key || ' (' || su.name_simple || ', '
         || case su.revelation_place when 'makkah' then 'Makkan' else 'Madinan' end
         || ' surah): ' || t.text,
       su.name_simple || ' ' || a.verse_key
from public.ayahs a
join public.surahs su on su.number = a.surah
join public.translations t on t.ayah_id = a.id and t.resource_id = 20
cross join public.sources s
where s.name = 'SAMPLE passages (dev only)';

-- Demo reviewer for the review web app. LOCAL ONLY: this password is a public test value.
do $$
declare uid uuid := '00000000-0000-0000-0000-00000000aaaa';
begin
  if exists (select 1 from auth.users where id = uid) then return; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token,
                          email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
          'reviewer@tadabbur.local', extensions.crypt('reviewer-demo-only', extensions.gen_salt('bf')),
          now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Demo Reviewer"}',
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', 'reviewer@tadabbur.local'),
          'email', now(), now(), now());
  insert into public.user_roles (user_id, role) values (uid, 'reviewer'), (uid, 'editor');
end $$;
