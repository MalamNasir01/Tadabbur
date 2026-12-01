-- M6: subscriptions groundwork (RevenueCat). Written only by the API (webhook); users read their own.
create table public.entitlements (
  user_id      uuid not null references auth.users (id) on delete cascade,
  entitlement  text not null check (entitlement in ('premium', 'family', 'institution', 'sponsor')),
  product_id   text,
  store        text check (store in ('app_store', 'play_store', 'stripe', 'promotional')),
  expires_at   timestamptz,          -- null = lifetime / until revoked
  updated_at   timestamptz not null default now(),
  last_event_id text,                -- RevenueCat event id, for idempotency
  primary key (user_id, entitlement)
);
alter table public.entitlements enable row level security;
create policy "entitlements: read own" on public.entitlements for select to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update, delete on public.entitlements from anon, authenticated;
