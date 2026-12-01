-- M1: public content tables (CLAUDE.md §9).
-- Rule: the app can read Quran content, and only *published* reflections/actions and *granted*
-- videos. Writes happen server-side (service role) through the API and ingestion jobs.

create extension if not exists pg_trgm with schema extensions;

-- Helper: does the signed-in user hold a role? Used by admin policies.
create table public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('reviewer', 'editor', 'admin', 'teacher')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
alter table public.user_roles enable row level security;
create policy "user_roles: read own" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.user_roles from anon, authenticated;

create or replace function public.has_role(wanted text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles where user_id = (select auth.uid()) and role = wanted
  );
$$;

-- ---------------------------------------------------------------- Quran text
create table public.surahs (
  number           smallint primary key check (number between 1 and 114),
  name_arabic      text not null,
  name_simple      text not null,
  name_translated  text not null,
  revelation_place text not null check (revelation_place in ('makkah', 'madinah')),
  ayah_count       smallint not null,
  bismillah_pre    boolean not null default true
);

create table public.ayahs (
  id               integer primary key,              -- Quran Foundation verse id (1..6236)
  surah            smallint not null references public.surahs (number),
  ayah             smallint not null,
  verse_key        text not null unique,              -- "2:255"
  text_uthmani     text not null,                     -- exact, never edited
  text_imlaei      text,
  text_search      text,                              -- normalised, no tashkeel (search only)
  juz              smallint not null check (juz between 1 and 30),
  hizb             smallint,
  page             smallint check (page between 1 and 604),
  revelation_place text check (revelation_place in ('makkah', 'madinah')),
  is_mutashabih    boolean not null default false,
  unique (surah, ayah)
);
create index ayahs_juz_idx on public.ayahs (juz);
create index ayahs_page_idx on public.ayahs (page);
create index ayahs_search_trgm on public.ayahs using gin (text_search extensions.gin_trgm_ops);

create table public.mutashabihat (
  id              bigint generated always as identity primary key,
  ayah_id         integer not null references public.ayahs (id),
  similar_ayah_id integer not null references public.ayahs (id),
  note            text
);

create table public.words (
  id              integer primary key,               -- Quran Foundation word id
  ayah_id         integer not null references public.ayahs (id) on delete cascade,
  position        smallint not null,
  text_uthmani    text not null,
  text_normalised text not null,
  transliteration text,
  translation_en  text,
  audio_url       text,                              -- relative QF path; streamed, never rehosted
  unique (ayah_id, position)
);

create table public.translations (
  id          bigint generated always as identity primary key,
  ayah_id     integer not null references public.ayahs (id) on delete cascade,
  resource_id integer not null,                      -- Quran Foundation resource id
  language    text not null,
  text        text not null,
  source_name text not null,                         -- credited wherever shown
  unique (ayah_id, resource_id)
);
create index translations_lang_idx on public.translations (language, ayah_id);
create index translations_text_trgm on public.translations
  using gin (text extensions.gin_trgm_ops);

-- ---------------------------------------------------------------- Sources & passages
create table public.sources (
  id               bigint generated always as identity primary key,
  type             text not null
    check (type in ('tafsir', 'hadith', 'asbab', 'book', 'video', 'scholar', 'translation')),
  name             text not null unique,
  licence_status   text not null default 'pending'
    check (licence_status in ('licensed', 'public_domain', 'pending', 'denied')),
  attribution_text text not null,
  url              text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.passages (
  id            bigint generated always as identity primary key,
  source_id     bigint not null references public.sources (id),
  ayah_start_id integer not null references public.ayahs (id),
  ayah_end_id   integer not null references public.ayahs (id),
  language      text not null,
  text          text not null,
  grading       text check (grading in ('sahih', 'hasan', 'daif', 'disputed', 'unknown')),
  ref           text,
  -- halfvec: pgvector's HNSW index caps `vector` at 2,000 dims; EMBED_DIMS is 2,048 (DECISIONS #16).
  embedding     extensions.halfvec(2048),
  created_at    timestamptz not null default now()
);
create index passages_ayah_idx on public.passages (ayah_start_id, ayah_end_id);
create index passages_embedding_hnsw on public.passages
  using hnsw (embedding extensions.halfvec_cosine_ops);

-- ---------------------------------------------------------------- Reflections (Tadabbur Cards)
create table public.reflections (
  id             bigint generated always as identity primary key,
  ayah_id        integer not null references public.ayahs (id),
  language       text not null,
  layer          text not null check (layer in ('meaning', 'context', 'lessons', 'action', 'teach')),
  body_json      jsonb not null,
  status         text not null default 'draft_ai'
    check (status in ('draft_ai', 'auto_checked', 'in_review', 'approved', 'published')),
  version        integer not null default 1,
  model_id       text,
  is_sample      boolean not null default false,     -- seeded demo content, never in prod
  created_by     uuid references auth.users (id),
  reviewed_by    uuid references auth.users (id),
  reviewed_at    timestamptz,
  review_comment text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index reflections_card_idx on public.reflections (ayah_id, language, status);

create table public.reflection_versions (
  id            bigint generated always as identity primary key,
  reflection_id bigint not null references public.reflections (id) on delete cascade,
  version       integer not null,
  body_json     jsonb not null,
  status        text not null,
  changed_by    uuid,
  changed_at    timestamptz not null default now()
);

create or replace function public.record_reflection_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.body_json is distinct from old.body_json
     or new.status is distinct from old.status then
    insert into public.reflection_versions (reflection_id, version, body_json, status, changed_by)
    values (new.id, new.version, new.body_json, new.status, coalesce(new.reviewed_by, new.created_by));
  end if;
  return new;
end;
$$;
create trigger reflections_history after insert or update on public.reflections
  for each row execute function public.record_reflection_version();

create table public.citations (
  id             bigint generated always as identity primary key,
  reflection_id  bigint not null references public.reflections (id) on delete cascade,
  passage_id     bigint not null references public.passages (id),
  sentence_index smallint not null,
  quote_span     text,
  display_ref    text not null
);
create index citations_reflection_idx on public.citations (reflection_id);

create table public.videos (
  id                bigint generated always as identity primary key,
  youtube_id        text not null,                   -- metadata only; never downloaded (§5.3)
  channel_id        text not null,
  title             text not null,
  ayah_start_id     integer not null references public.ayahs (id),
  ayah_end_id       integer not null references public.ayahs (id),
  start_sec         integer not null default 0,
  end_sec           integer,
  permission_status text not null default 'pending'
    check (permission_status in ('granted', 'pending', 'denied')),
  created_at        timestamptz not null default now()
);

create table public.actions (
  id         bigint generated always as identity primary key,
  ayah_id    integer not null references public.ayahs (id),
  language   text not null,
  text       text not null,
  status     text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);

create trigger sources_set_updated_at before update on public.sources
  for each row execute function public.set_updated_at();
create trigger reflections_set_updated_at before update on public.reflections
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- RLS
alter table public.surahs enable row level security;
alter table public.ayahs enable row level security;
alter table public.mutashabihat enable row level security;
alter table public.words enable row level security;
alter table public.translations enable row level security;
alter table public.sources enable row level security;
alter table public.passages enable row level security;
alter table public.reflections enable row level security;
alter table public.reflection_versions enable row level security;
alter table public.citations enable row level security;
alter table public.videos enable row level security;
alter table public.actions enable row level security;

create policy "surahs: public read" on public.surahs for select to anon, authenticated using (true);
create policy "ayahs: public read" on public.ayahs for select to anon, authenticated using (true);
create policy "mutashabihat: public read" on public.mutashabihat
  for select to anon, authenticated using (true);
create policy "words: public read" on public.words for select to anon, authenticated using (true);
create policy "translations: public read" on public.translations
  for select to anon, authenticated using (true);
create policy "sources: public read" on public.sources
  for select to anon, authenticated using (true);

-- Only published content is visible to the app (§5.2). Reviewers see everything.
create policy "reflections: published only" on public.reflections
  for select to anon, authenticated using (status = 'published');
create policy "reflections: reviewers read all" on public.reflections
  for select to authenticated using (public.has_role('reviewer') or public.has_role('editor'));
create policy "citations: of published reflections" on public.citations
  for select to anon, authenticated using (
    exists (select 1 from public.reflections r
            where r.id = reflection_id and r.status = 'published')
  );
create policy "videos: permitted only" on public.videos
  for select to anon, authenticated using (permission_status = 'granted');
create policy "actions: published only" on public.actions
  for select to anon, authenticated using (status = 'published');
-- passages and reflection_versions: no client policies. Served through the API only.

revoke insert, update, delete on
  public.surahs, public.ayahs, public.mutashabihat, public.words, public.translations,
  public.sources, public.passages, public.reflections, public.reflection_versions,
  public.citations, public.videos, public.actions
from anon, authenticated;
