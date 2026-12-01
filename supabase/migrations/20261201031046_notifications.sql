
create extension if not exists pg_net;
create extension if not exists pg_cron;
create table if not exists private.secrets (name text primary key, value text not null);
revoke all on private.secrets from public, anon, authenticated;


create function public.hf_secrets() returns jsonb language sql stable security definer set search_path='' as
$$ select coalesce(jsonb_object_agg(name,value),'{}'::jsonb) from private.secrets $$;
revoke execute on function public.hf_secrets() from public, anon, authenticated;
grant execute on function public.hf_secrets() to service_role;

create function public.hf_set_secret(k text, v text) returns void language sql security definer set search_path='' as
$$ insert into private.secrets(name,value) values (k,v) on conflict (name) do update set value=excluded.value $$;
revoke execute on function public.hf_set_secret(text,text) from public, anon, authenticated;
grant execute on function public.hf_set_secret(text,text) to service_role;

create function public.set_line_config(token text, secret text) returns void language plpgsql security definer set search_path='' as $$
begin
  if not private.is_admin() then raise exception 'admin only' using errcode='42501'; end if;
  if coalesce(token,'')<>'' then insert into private.secrets values ('line_token',trim(token)) on conflict (name) do update set value=excluded.value; end if;
  if coalesce(secret,'')<>'' then insert into private.secrets values ('line_secret',trim(secret)) on conflict (name) do update set value=excluded.value; end if;
end $$;
create function public.line_status() returns jsonb language sql stable security definer set search_path='' as
$$ select case when private.is_admin() then jsonb_build_object(
   'token', exists(select 1 from private.secrets where name='line_token'),
   'secret', exists(select 1 from private.secrets where name='line_secret'),
   'group', exists(select 1 from private.secrets where name='line_group')) else null end $$;
revoke execute on function public.set_line_config(text,text), public.line_status() from public, anon;
grant execute on function public.set_line_config(text,text), public.line_status() to authenticated;

create table public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) < 1000),
  p256dh text not null check (char_length(p256dh) < 200),
  auth text not null check (char_length(auth) < 100),
  ua text not null default '' check (char_length(ua) < 300),
  created_at timestamptz not null default now()
);
create index push_subs_user on public.push_subs(user_id);
alter table public.push_subs enable row level security;
create policy p_push_select on public.push_subs for select to authenticated using (user_id = (select auth.uid()));
create policy p_push_insert on public.push_subs for insert to authenticated with check (user_id = (select auth.uid()));
create policy p_push_update on public.push_subs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy p_push_delete on public.push_subs for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subs from anon;

create function private.hf_notify(payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare sec text;
begin
  select value into sec from private.secrets where name='hook';
  perform net.http_post(url := 'https://wexfavcarfugsnvnesjn.supabase.co/functions/v1/notify', body := payload,
    headers := jsonb_build_object('Content-Type','application/json','x-hf-secret',sec), timeout_milliseconds := 8000);
exception when others then raise warning 'hf_notify failed: %', sqlerrm;
end $$;

create function private.tasks_assign() returns trigger language plpgsql security definer set search_path='' as $$
declare newm text[]; oldm text[] := '{}'; actor text; added text[];
begin
  newm := array_remove(coalesce(new.team,'{}') || nullif(new.owner,''), null);
  if tg_op='UPDATE' then oldm := array_remove(coalesce(old.team,'{}') || nullif(old.owner,''), null); end if;
  select member_id into actor from public.profiles where user_id = auth.uid();
  select coalesce(array_agg(distinct x),'{}') into added from unnest(newm) x where not (x = any(oldm)) and x is distinct from actor;
  if cardinality(added) > 0 then
    perform private.hf_notify(jsonb_build_object('type','assign','kind','task','title',new.title,'due',new.due,'owner',new.owner,'members',to_jsonb(added)));
  end if;
  return new;
end $$;
create function private.missions_assign() returns trigger language plpgsql security definer set search_path='' as $$
declare oldm text[] := '{}'; actor text; added text[];
begin
  if tg_op='UPDATE' then oldm := coalesce(old.team,'{}'); end if;
  select member_id into actor from public.profiles where user_id = auth.uid();
  select coalesce(array_agg(distinct x),'{}') into added from unnest(coalesce(new.team,'{}')) x where not (x = any(oldm)) and x is distinct from actor;
  if cardinality(added) > 0 then
    perform private.hf_notify(jsonb_build_object('type','assign','kind','mission','title',new.title,'date',new.date,'s',new.s,'e',new.e,'members',to_jsonb(added)));
  end if;
  return new;
end $$;
create function private.profiles_join() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status = 'pending' then
    perform private.hf_notify(jsonb_build_object('type','join','email',new.email,'member_id',new.member_id,'requested_name',new.requested_name));
  end if;
  return new;
end $$;
create trigger tasks_assign_t after insert or update of owner, team on public.tasks for each row execute function private.tasks_assign();
create trigger missions_assign_t after insert or update of team on public.missions for each row execute function private.missions_assign();
create trigger profiles_join_t after insert on public.profiles for each row execute function private.profiles_join();
revoke execute on function private.hf_notify(jsonb), private.tasks_assign(), private.missions_assign(), private.profiles_join() from public, anon, authenticated;

select cron.schedule('hellfact-daily', '0 0 * * *', $cron$ select private.hf_notify('{"type":"daily"}'::jsonb) $cron$);
