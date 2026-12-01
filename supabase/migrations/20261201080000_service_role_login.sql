-- Deployed services connect as their own login (tadabbur_svc), not as postgres, and that login
-- cannot be granted read access to auth.users on hosted Supabase. The API only needs to know
-- whether a user still exists (deleted accounts' tokens must stop working, §5.4), so it asks
-- this function instead. It returns a yes/no only, and only server-side roles may call it.
create or replace function public.auth_user_exists(u uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from auth.users where id = u) $$;

revoke execute on function public.auth_user_exists(uuid) from public, anon, authenticated;
grant execute on function public.auth_user_exists(uuid) to service_role;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tadabbur_svc') then
    grant execute on function public.auth_user_exists(uuid) to tadabbur_svc;
  end if;
end $$;
