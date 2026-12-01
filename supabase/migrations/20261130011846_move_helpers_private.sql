create schema if not exists private;
grant usage on schema private to authenticated;
create function private.is_approved() returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where user_id = auth.uid() and status = 'approved') $$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where user_id = auth.uid() and status = 'approved' and is_admin) $$;
revoke execute on function private.is_approved(), private.is_admin() from public, anon;
grant execute on function private.is_approved(), private.is_admin() to authenticated;

drop policy p_profiles_select on public.profiles;
drop policy p_profiles_update on public.profiles;
drop policy p_profiles_delete on public.profiles;
create policy p_profiles_select on public.profiles for select to authenticated using (user_id = (select auth.uid()) or (select private.is_approved()));
create policy p_profiles_update on public.profiles for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy p_profiles_delete on public.profiles for delete to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
do $$ declare t text; begin
  foreach t in array array['members','tasks','missions','gear'] loop
    execute format('drop policy p_%1$s_select on public.%1$s; drop policy p_%1$s_insert on public.%1$s; drop policy p_%1$s_update on public.%1$s; drop policy p_%1$s_delete on public.%1$s', t);
    execute format('create policy p_%1$s_select on public.%1$s for select to authenticated using ((select private.is_approved()))', t);
    execute format('create policy p_%1$s_insert on public.%1$s for insert to authenticated with check ((select private.is_approved()))', t);
    execute format('create policy p_%1$s_update on public.%1$s for update to authenticated using ((select private.is_approved())) with check ((select private.is_approved()))', t);
    execute format('create policy p_%1$s_delete on public.%1$s for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;
drop function public.is_approved();
drop function public.is_admin();
revoke all on table public.members, public.profiles, public.tasks, public.missions, public.gear from anon;
