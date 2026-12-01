-- Hardening after the 2026-12-01 review.
-- 1. Auto-admin happens once only (first account ever), never again.
-- 2. The last approved admin cannot be deleted or demoted.
-- 3. Join-request notifications to admins are throttled (1 per user per 10 min).
-- 4. Emails are no longer stored on profiles; only admins can read them (from auth.users).

-- 1. bootstrap-once admin -------------------------------------------------------
insert into private.secrets(name, value)
select 'bootstrapped', now()::text
where exists (select 1 from public.profiles where status = 'approved' and is_admin)
on conflict (name) do nothing;

create function private.profiles_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('hellfact_bootstrap'));
  if not exists (select 1 from private.secrets where name = 'bootstrapped') then
    new.status := 'approved';
    new.is_admin := true;
    insert into private.secrets(name, value) values ('bootstrapped', now()::text);
  else
    new.status := 'pending';
    new.is_admin := false;
  end if;
  new.created_at := now();
  return new;
end $$;

drop trigger profiles_bi on public.profiles;
create trigger profiles_bi before insert on public.profiles
  for each row execute function private.profiles_before_insert();
drop function public.profiles_before_insert();

-- 2. always keep one admin ------------------------------------------------------
create function private.profiles_keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'approved' and old.is_admin
     and (tg_op = 'DELETE' or not (new.status = 'approved' and new.is_admin))
     and not exists (select 1 from public.profiles
                     where status = 'approved' and is_admin and user_id <> old.user_id) then
    raise exception 'ต้องมีแอดมินอย่างน้อย 1 คน' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger profiles_keep_admin before update or delete on public.profiles
  for each row execute function private.profiles_keep_admin();

-- 3 + 4. join notifications: throttled, email read from auth.users ---------------
create table private.join_notified (
  user_id uuid primary key,
  at timestamptz not null
);
revoke all on private.join_notified from public, anon, authenticated;

create or replace function private.profiles_join() returns trigger
language plpgsql security definer set search_path = '' as $$
declare em text;
begin
  if new.status <> 'pending' then return new; end if;
  if exists (select 1 from private.join_notified
             where user_id = new.user_id and at > now() - interval '10 minutes') then
    return new;
  end if;
  insert into private.join_notified(user_id, at) values (new.user_id, now())
    on conflict (user_id) do update set at = excluded.at;
  select email into em from auth.users where id = new.user_id;
  perform private.hf_notify(jsonb_build_object('type', 'join', 'email', em,
    'member_id', new.member_id, 'requested_name', new.requested_name));
  return new;
end $$;

create function public.admin_emails() returns table(user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text
  from auth.users u join public.profiles p on p.user_id = u.id
  where private.is_admin()
$$;
revoke execute on function public.admin_emails() from public, anon;
grant execute on function public.admin_emails() to authenticated;

alter table public.profiles drop column email;

revoke execute on function private.profiles_before_insert(), private.profiles_keep_admin(),
  private.profiles_join() from public, anon, authenticated;
