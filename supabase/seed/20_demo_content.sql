-- Local-only demo content for MOCK_MODE (CLAUDE.md §5.5). Every row is_sample = true and the
-- app shows "SAMPLE — NOT SCHOLAR-REVIEWED". No translation text is stored in this file: the
-- cited passage is copied at seed time from the git-ignored launch-scope data.
-- The sample card only restates the ayah's own translation. No hadith, no occasion of revelation.

insert into public.sources (type, name, licence_status, attribution_text, url) values
  ('translation', 'Saheeh International', 'licensed',
   'Translation: Saheeh International, via Quran Foundation', 'https://quran.foundation'),
  ('book', 'Quran Foundation chapter metadata', 'licensed',
   'Chapter information: Quran Foundation', 'https://quran.foundation'),
  -- Registered but NOT ingestible until the publisher confirms (OPEN_ITEMS #28).
  ('book', 'The Qur''an Project', 'pending',
   'The Qur''an: With Surah Introductions and Appendices, The Qur''an Project (9th print, 2023)',
   'https://www.quranproject.org')
on conflict (name) do nothing;

do $$
declare
  a_id integer;
  p_tr bigint;
  p_meta bigint;
  r bigint;
begin
  select id into a_id from public.ayahs where verse_key = '1:5';
  if a_id is null then
    raise notice 'demo content skipped: run `pnpm seed:fetch` first';
    return;
  end if;

  insert into public.passages (source_id, ayah_start_id, ayah_end_id, language, text, ref)
  select s.id, a_id, a_id, 'en', t.text, 'Al-Fatihah 1:5'
  from public.sources s, public.translations t
  where s.name = 'Saheeh International' and t.ayah_id = a_id and t.resource_id = 20
  returning id into p_tr;

  insert into public.passages (source_id, ayah_start_id, ayah_end_id, language, text, ref)
  select s.id, a_id, a_id, 'en',
         'Surah ' || su.name_simple || ': revelation place ' || su.revelation_place, 'Surah 1'
  from public.sources s, public.surahs su
  where s.name = 'Quran Foundation chapter metadata' and su.number = 1
  returning id into p_meta;

  insert into public.reflections (ayah_id, language, layer, status, is_sample, model_id, body_json)
  values (a_id, 'en', 'meaning', 'published', true, 'sample', jsonb_build_object('sentences',
    jsonb_build_array('In this ayah the believer says to Allah: it is You alone we worship, and You alone we ask for help.')))
  returning id into r;
  insert into public.citations (reflection_id, passage_id, sentence_index, display_ref)
  values (r, p_tr, 0, 'Al-Fatihah 1:5, Saheeh International');

  insert into public.reflections (ayah_id, language, layer, status, is_sample, model_id, body_json)
  values (a_id, 'en', 'context', 'published', true, 'sample', jsonb_build_object(
    'period', 'Makkan', 'place', 'makkah', 'occasion', null, 'occasion_grading', null,
    'sentences', jsonb_build_array('Al-Fatihah is listed as a Makkan surah.')))
  returning id into r;
  insert into public.citations (reflection_id, passage_id, sentence_index, display_ref)
  values (r, p_meta, 0, 'Quran Foundation, chapter information');

  insert into public.reflections (ayah_id, language, layer, status, is_sample, model_id, body_json)
  values (a_id, 'en', 'lessons', 'published', true, 'sample', jsonb_build_object('sentences',
    jsonb_build_array('Worship is for Allah alone.', 'Help is sought from Allah alone.')))
  returning id into r;
  insert into public.citations (reflection_id, passage_id, sentence_index, display_ref) values
    (r, p_tr, 0, 'Al-Fatihah 1:5, Saheeh International'),
    (r, p_tr, 1, 'Al-Fatihah 1:5, Saheeh International');

  insert into public.reflections (ayah_id, language, layer, status, is_sample, model_id, body_json)
  values (a_id, 'en', 'action', 'published', true, 'sample', jsonb_build_object('sentences',
    jsonb_build_array('This week, before you start one task each day, pause and ask Allah for help with it.')))
  returning id into r;
  insert into public.citations (reflection_id, passage_id, sentence_index, display_ref)
  values (r, p_tr, 0, 'Al-Fatihah 1:5, Saheeh International');

  insert into public.reflections (ayah_id, language, layer, status, is_sample, model_id, body_json)
  values (a_id, 'en', 'teach', 'published', true, 'sample', jsonb_build_object('sentences',
    jsonb_build_array('We worship only Allah, and we ask only Allah to help us.')))
  returning id into r;
  insert into public.citations (reflection_id, passage_id, sentence_index, display_ref)
  values (r, p_tr, 0, 'Al-Fatihah 1:5, Saheeh International');

  insert into public.actions (ayah_id, language, text, status)
  values (a_id, 'en', 'Before you start one task each day this week, pause and ask Allah for help with it.', 'published');

  -- A draft that must never reach the app (tested in supabase/tests and the API tests).
  insert into public.reflections (ayah_id, language, layer, status, is_sample, model_id, body_json)
  values (a_id, 'en', 'meaning', 'draft_ai', true, 'sample',
          jsonb_build_object('sentences', jsonb_build_array('UNPUBLISHED DRAFT — must not be visible')));
end $$;
