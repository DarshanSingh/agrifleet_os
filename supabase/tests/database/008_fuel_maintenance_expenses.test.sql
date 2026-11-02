-- pgTAP tests for migration 0008 (diesel, maintenance, expenses).
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'owner@t.local'),
  ('00000000-0000-4000-8000-0000000000f1', 'fm@t.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'op1@t.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'op2@t.local'),
  ('00000000-0000-4000-8000-0000000000a7', 'acct@t.local'),
  ('00000000-0000-4000-8000-0000000000c2', 'other@t.local');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select public.create_organization('Fleet One', 'fleet-one', 'HR');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select public.create_organization('Fleet Two', 'fleet-two', 'PB');
reset role;

create temp table ctx (org uuid, org2 uuid, baler uuid, labour uuid, labour2 uuid, fuel1 uuid, rep uuid);
insert into ctx (org, org2) select
  (select id from public.organizations where slug = 'fleet-one'),
  (select id from public.organizations where slug = 'fleet-two');
insert into public.machines (organization_id, category_id, name)
select org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'baler'), 'Baler 1'
from ctx;
update ctx set
  baler = (select id from public.machines where name = 'Baler 1'),
  labour = (select id from public.expense_categories e where e.organization_id = ctx.org and e.code = 'labour'),
  labour2 = (select id from public.expense_categories e where e.organization_id = ctx.org2 and e.code = 'labour'),
  fuel1 = gen_random_uuid();
grant select, update on ctx to authenticated;

insert into public.organization_members (organization_id, user_id, role)
select org, u, r from ctx, (values
  ('00000000-0000-4000-8000-0000000000f1'::uuid, 'fleet_manager'),
  ('00000000-0000-4000-8000-0000000000b1'::uuid, 'operator'),
  ('00000000-0000-4000-8000-0000000000b2'::uuid, 'operator'),
  ('00000000-0000-4000-8000-0000000000a7'::uuid, 'accountant')) v(u, r);

select is((select count(*)::int from public.expense_categories, ctx where organization_id = ctx.org), 10,
  'a business gets the 10 built-in expense heads');
select is((select count(*)::int from public.organizations o
           where not exists (select 1 from public.expense_categories e where e.organization_id = o.id)), 0,
  'every business has expense heads');

-- ---------------------------------------------------------------------------
-- Diesel
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select lives_ok(
  $$ insert into public.fuel_logs (id, organization_id, machine_id, operator_id, litres, amount_paise, meter_reading, client_created_at)
     select fuel1, org, baler, '00000000-0000-4000-8000-0000000000b1', 40, 360000, 1520.5, now() from ctx $$,
  'operator logs their own diesel (offline id)');
select throws_ok(
  $$ insert into public.fuel_logs (id, organization_id, machine_id, operator_id, litres)
     select fuel1, org, baler, '00000000-0000-4000-8000-0000000000b1', 40 from ctx $$,
  '23505', null, 're-sending the same entry is rejected (idempotent sync)');
select throws_ok(
  $$ insert into public.fuel_logs (organization_id, machine_id, operator_id, litres)
     select org, baler, '00000000-0000-4000-8000-0000000000b2', 10 from ctx $$,
  '42501', null, 'operator cannot log diesel for someone else');
select throws_ok(
  $$ insert into public.fuel_logs (organization_id, machine_id, operator_id, litres)
     select org, baler, '00000000-0000-4000-8000-0000000000b1', 0 from ctx $$,
  '23514', null, 'litres must be more than zero');
select is_empty($$ update public.fuel_logs set voided_at = now() returning id $$,
  'operator cannot void diesel entries');
select results_eq($$ select litres from public.fuel_logs $$, array[40.00::numeric], 'operator sees their own diesel');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000b2');
set local role authenticated;
select is_empty($$ select id from public.fuel_logs $$, 'another operator does not see it');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select is((select count(*)::int from public.fuel_logs), 1, 'accountant sees diesel');
select is_empty($$ update public.fuel_logs set voided_at = now() returning id $$, 'accountant cannot void diesel');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
select lives_ok(
  $$ insert into public.fuel_logs (organization_id, machine_id, litres, amount_paise) select org, baler, 20, 180000 from ctx $$,
  'fleet manager logs diesel');
select lives_ok($$ update public.fuel_logs set voided_at = now() from ctx where fuel_logs.id = ctx.fuel1 $$,
  'fleet manager voids a wrong entry');
select throws_ok($$ update public.fuel_logs set voided_at = null from ctx where fuel_logs.id = ctx.fuel1 $$,
  '42501', null, 'voiding is one-way');
select throws_ok($$ update public.fuel_logs set litres = 1 $$,
  '42501', null, 'diesel entries are never edited, only voided');
select throws_ok($$ delete from public.fuel_logs $$, '42501', null, 'diesel entries are never deleted');
reset role;

-- ---------------------------------------------------------------------------
-- Maintenance
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select lives_ok(
  $$ insert into public.maintenance_records (organization_id, machine_id, description)
     select org, baler, 'Knotter not tying' from ctx $$,
  'operator reports a breakdown');
select is((select status from public.machines where name = 'Baler 1'), 'in_repair',
  'reporting a breakdown puts the machine in repair');
select throws_ok(
  $$ insert into public.maintenance_records (organization_id, machine_id, description, cost_paise)
     select org, baler, 'Cheap fix', 100 from ctx $$,
  '42501', null, 'operator cannot enter repair costs');
select throws_ok(
  $$ insert into public.maintenance_records (organization_id, machine_id, kind, description)
     select org, baler, 'service', 'Oil change' from ctx $$,
  '42501', null, 'operator can only report breakdowns');
select results_eq($$ select description from public.maintenance_records $$, array['Knotter not tying'],
  'operator sees their own report');
select is_empty($$ update public.maintenance_records set status = 'fixed' returning id $$,
  'operator cannot close a repair');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select is_empty($$ select id from public.maintenance_records $$, 'accountant does not see repair records');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
update ctx set rep = (select id from public.maintenance_records where description = 'Knotter not tying');
select lives_ok(
  $$ insert into public.maintenance_records (organization_id, machine_id, kind, description, cost_paise)
     select org, baler, 'service', 'Oil change', 150000 from ctx $$,
  'fleet manager records a service');
select is((select status from public.machines where name = 'Baler 1'), 'in_repair',
  'a service does not change the machine status');
select lives_ok(
  $$ update public.maintenance_records set status = 'fixed', cost_paise = 250000, vendor = 'Jind workshop'
     from ctx where maintenance_records.id = ctx.rep $$,
  'fleet manager closes the breakdown with its cost');
select isnt((select fixed_on from public.maintenance_records, ctx where maintenance_records.id = ctx.rep), null,
  'fixed date defaults to today');
select is((select status from public.machines where name = 'Baler 1'), 'active',
  'fixing the last breakdown puts the machine back to work');

-- Moving an open breakdown to another machine moves the "in repair" status too.
insert into public.machines (organization_id, category_id, name)
select org, (select category_id from public.machines where name = 'Baler 1'), 'Baler 2' from ctx;
select lives_ok(
  $$ insert into public.maintenance_records (organization_id, machine_id, description)
     select org, baler, 'Wrong machine picked' from ctx $$,
  'a breakdown is recorded against the wrong machine');
select lives_ok(
  $$ update public.maintenance_records set machine_id = (select id from public.machines where name = 'Baler 2')
     where description = 'Wrong machine picked' $$,
  'fleet manager moves it to the right machine');
select is(
  (select string_agg(name || '=' || status, ',' order by name) from public.machines where name like 'Baler _'),
  'Baler 1=active,Baler 2=in_repair',
  'both machines'' statuses follow the move');
reset role;

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
select is_empty($$ select id from public.expenses $$, 'fleet manager does not see expenses');
select throws_ok(
  $$ insert into public.expenses (organization_id, category_id, amount_paise) select org, labour, 100 from ctx $$,
  '42501', null, 'fleet manager cannot add expenses');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select lives_ok(
  $$ insert into public.expenses (organization_id, category_id, machine_id, amount_paise, payment_mode)
     select org, labour, baler, 500000, 'cash' from ctx $$,
  'accountant adds a labour expense for the baler');
select throws_ok(
  $$ insert into public.expenses (organization_id, category_id, amount_paise) select org, labour, 0 from ctx $$,
  '23514', null, 'an expense needs an amount');
select lives_ok(
  $$ insert into public.expense_categories (organization_id, name) select org, 'Mobile recharge' from ctx $$,
  'accountant adds a custom expense head');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select is_empty($$ select id from public.expenses $$, 'operators do not see expenses');
reset role;

-- ---------------------------------------------------------------------------
-- Other business
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty($$ select id from public.fuel_logs, ctx where organization_id = ctx.org $$, 'other business sees no diesel');
select is_empty($$ select id from public.expenses, ctx where organization_id = ctx.org $$, 'other business sees no expenses');
select throws_ok(
  $$ insert into public.expenses (organization_id, category_id, machine_id, amount_paise)
     select org2, labour2, baler, 100 from ctx $$,
  '23503', null, 'cannot charge an expense to another business''s machine');
reset role;

select is_empty(
  $$ select id from public.audit_logs where entity_type in ('fuel_log', 'maintenance', 'expense')
     and metadata::text ~* '(knotter|workshop|oil)' $$,
  'audit metadata has no free text');

select * from finish();
rollback;
