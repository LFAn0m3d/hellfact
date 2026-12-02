-- Equipment checkout log: one row per borrow; back_at/cond_back are filled on return.
create table public.gear_log (
  id text primary key default gen_random_uuid()::text,
  gear_id text not null references public.gear(id) on delete cascade,
  who text not null default '',
  out_at text not null check (out_at ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d$'),
  due text not null default '',
  cond_out text not null default '' check (char_length(cond_out) <= 300),
  back_at text not null default '' check (back_at = '' or back_at ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d$'),
  cond_back text not null default '' check (char_length(cond_back) <= 300),
  created_at timestamptz not null default now()
);
create index gear_log_gear_idx on public.gear_log(gear_id);
alter table public.gear_log enable row level security;
create policy p_gear_log_select on public.gear_log for select to authenticated using ((select private.is_approved()));
create policy p_gear_log_insert on public.gear_log for insert to authenticated with check ((select private.is_approved()));
create policy p_gear_log_update on public.gear_log for update to authenticated using ((select private.is_approved())) with check ((select private.is_approved()));
create policy p_gear_log_delete on public.gear_log for delete to authenticated using ((select private.is_admin()));
revoke all on table public.gear_log from anon;
alter publication supabase_realtime add table public.gear_log;
