create table public.members (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 60),
  role text not null default '' check (char_length(role) <= 80),
  year text not null default '' check (char_length(year) <= 30),
  ord int not null default 99,
  classes jsonb not null default '[]'::jsonb check (jsonb_typeof(classes) = 'array'),
  created_at timestamptz not null default now()
);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  member_id text references public.members(id) on delete set null,
  requested_name text check (char_length(requested_name) <= 60),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index profiles_member_approved on public.profiles(member_id) where status = 'approved' and member_id is not null;
create table public.tasks (
  id text primary key default gen_random_uuid()::text,
  title text not null check (char_length(title) between 1 and 200),
  owner text not null default '',
  team text[] not null default '{}',
  start text not null default '',
  due text not null default '',
  pri text not null default 'normal' check (pri in ('urgent','high','normal')),
  progress int not null default 0 check (progress between 0 and 100),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create table public.missions (
  id text primary key default gen_random_uuid()::text,
  title text not null check (char_length(title) between 1 and 200),
  date text not null,
  s text not null,
  e text not null,
  team text[] not null default '{}',
  place text not null default '' check (char_length(place) <= 120),
  note text not null default '' check (char_length(note) <= 600),
  created_at timestamptz not null default now()
);
create table public.gear (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 120),
  code text not null default '' check (char_length(code) <= 40),
  cat text not null default '',
  status text not null default 'ready' check (status in ('ready','borrowed','repair','broken')),
  holder text not null default '',
  back text not null default '',
  note text not null default '' check (char_length(note) <= 600),
  created_at timestamptz not null default now()
);

create function public.is_approved() returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where user_id = auth.uid() and status = 'approved') $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where user_id = auth.uid() and status = 'approved' and is_admin) $$;

-- first account ever becomes the approved admin; everyone after starts pending
create function public.profiles_before_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.profiles where is_admin and status = 'approved') then
    new.status := 'pending'; new.is_admin := false;
  else
    new.status := 'approved'; new.is_admin := true;
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger profiles_bi before insert on public.profiles for each row execute function public.profiles_before_insert();

-- names a pending user may pick from
create function public.unclaimed_members() returns table(id text, name text, year text, role text) language sql stable security definer set search_path = '' as
$$ select m.id, m.name, m.year, m.role from public.members m
   where auth.uid() is not null
     and not exists(select 1 from public.profiles p where p.member_id = m.id and p.status = 'approved')
   order by m.ord, m.name $$;

revoke execute on function public.unclaimed_members() from public, anon;
grant execute on function public.unclaimed_members() to authenticated;
revoke execute on function public.profiles_before_insert() from public, anon, authenticated;

alter table public.members enable row level security;
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.missions enable row level security;
alter table public.gear enable row level security;

create policy p_profiles_select on public.profiles for select to authenticated using (user_id = (select auth.uid()) or (select public.is_approved()));
create policy p_profiles_insert on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy p_profiles_update on public.profiles for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy p_profiles_delete on public.profiles for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

do $$ declare t text; begin
  foreach t in array array['members','tasks','missions','gear'] loop
    execute format('create policy p_%1$s_select on public.%1$s for select to authenticated using ((select public.is_approved()))', t);
    execute format('create policy p_%1$s_insert on public.%1$s for insert to authenticated with check ((select public.is_approved()))', t);
    execute format('create policy p_%1$s_update on public.%1$s for update to authenticated using ((select public.is_approved())) with check ((select public.is_approved()))', t);
    execute format('create policy p_%1$s_delete on public.%1$s for delete to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;

create index profiles_member_idx on public.profiles(member_id);

alter publication supabase_realtime add table public.members, public.tasks, public.missions, public.gear, public.profiles;
