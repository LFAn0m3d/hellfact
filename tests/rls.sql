-- Permission tests for the HELLFACT database.
-- Runs inside one transaction and rolls back, so it is safe on the live project.
-- Run with: psql "$DATABASE_URL" -f tests/rls.sql   (or paste into the Supabase SQL editor)
-- Any failed check raises 'FAIL: ...'; a clean run ends with 'ALL RLS TESTS PASSED'.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'member@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'pending@test.local', 'authenticated', 'authenticated');
insert into public.members (id, name) values ('t-m-a', 'TEST ADMIN'), ('t-m-b', 'TEST MEMBER'), ('t-m-c', 'TEST PENDING');
insert into public.tasks (id, title) values ('t-task', 'TEST TASK');

-- sign-ups always start pending once the club is bootstrapped
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
insert into public.profiles (user_id, member_id) values ('00000000-0000-0000-0000-0000000000c1', 't-m-c');
do $$ begin
  if (select status from public.profiles where user_id = auth.uid()) <> 'pending' then raise exception 'FAIL: new sign-up not pending'; end if;
  if (select count(*) from public.members) <> 0 then raise exception 'FAIL: pending user can read members'; end if;
  if (select count(*) from public.tasks) <> 0 then raise exception 'FAIL: pending user can read tasks'; end if;
  if (select count(*) from public.unclaimed_members()) = 0 then raise exception 'FAIL: pending user cannot see names to pick'; end if;
  if exists (select 1 from public.admin_emails()) then raise exception 'FAIL: pending user can read emails'; end if;
end $$;
with u as (update public.profiles set status = 'approved', is_admin = true where user_id = auth.uid() returning 1)
select case when count(*) = 0 then 'ok' else 'FAIL' end as self_approve_blocked from u;
do $$ begin
  if (select status from public.profiles where user_id = auth.uid()) <> 'pending' then raise exception 'FAIL: user approved themselves'; end if;
end $$;

-- set up an approved admin and an approved member (as table owner)
reset role;
insert into public.profiles (user_id, member_id) values
  ('00000000-0000-0000-0000-0000000000a1', 't-m-a'), ('00000000-0000-0000-0000-0000000000b1', 't-m-b');
update public.profiles set status = 'approved', is_admin = true where user_id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set status = 'approved' where user_id = '00000000-0000-0000-0000-0000000000b1';

-- approved member: reads and edits, cannot delete, cannot read emails
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$ declare n int; begin
  if (select count(*) from public.tasks where id = 't-task') <> 1 then raise exception 'FAIL: member cannot read tasks'; end if;
  update public.tasks set progress = 50 where id = 't-task';
  if (select progress from public.tasks where id = 't-task') <> 50 then raise exception 'FAIL: member cannot edit task'; end if;
  delete from public.tasks where id = 't-task';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: non-admin deleted a task'; end if;
  if exists (select 1 from public.admin_emails()) then raise exception 'FAIL: non-admin can read emails'; end if;
  update public.profiles set is_admin = true where user_id = auth.uid();
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: member made themselves admin'; end if;
end $$;

-- admin: reads emails, deletes
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$ declare n int; begin
  if not exists (select 1 from public.admin_emails() where email = 'member@test.local') then raise exception 'FAIL: admin cannot read emails'; end if;
  delete from public.tasks where id = 't-task';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin cannot delete'; end if;
end $$;

-- the last admin cannot be removed
reset role;
update public.profiles set is_admin = false where is_admin and user_id <> '00000000-0000-0000-0000-0000000000a1';
do $$ begin
  begin
    update public.profiles set is_admin = false where user_id = '00000000-0000-0000-0000-0000000000a1';
    raise exception 'FAIL: last admin was demoted';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    delete from public.profiles where user_id = '00000000-0000-0000-0000-0000000000a1';
    raise exception 'FAIL: last admin was deleted';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

-- anonymous visitors get nothing
set local role anon;
do $$ begin
  begin
    perform 1 from public.members limit 1;
    raise exception 'FAIL: anon can read members';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'ALL RLS TESTS PASSED' as result;
rollback;
