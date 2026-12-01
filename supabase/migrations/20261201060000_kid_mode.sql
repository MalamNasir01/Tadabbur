-- M5: kid mode is enforced in the database too, not only in the app (§5.4: no social features
-- and no free-text sharing for minors).
create or replace function public.is_kid(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select kid_mode from public.profiles where id = uid), false);
$$;

drop policy "circle_posts: members write own" on public.circle_posts;
create policy "circle_posts: members write own, never in kid mode" on public.circle_posts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_circle_member(circle_id)
              and not public.is_kid((select auth.uid())));

-- Donating recordings is never offered to children.
create policy "consents: no research donation in kid mode" on public.consents
  as restrictive for insert to authenticated
  with check (not (type = 'donate_audio' and public.is_kid((select auth.uid()))));
