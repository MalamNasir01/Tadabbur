-- M3: recitation sessions.

-- Single-use, short-lived WebSocket tokens (§5.1): the speech service claims the jti atomically,
-- so a token works once even across several speech instances.
alter table public.recitation_sessions
  add column token_jti text unique,
  add column token_expires_at timestamptz,
  add column token_used_at timestamptz,
  add column mode text not null default 'hidden' check (mode in ('hidden', 'follow')),
  add column words_total integer,
  add column words_correct integer;

-- Users read their own sessions (owner policy exists); token columns are never needed by the app.
revoke select (token_jti, token_expires_at, token_used_at) on public.recitation_sessions from authenticated;

create index recitation_mistakes_session_idx on public.recitation_mistakes (session_id);
create index recitation_sessions_user_idx on public.recitation_sessions (user_id, started_at desc);
