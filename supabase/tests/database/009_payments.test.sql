-- pgTAP tests for migration 0010 (payments, receivables).
begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'owner@t.local'),
  ('00000000-0000-4000-8000-0000000000f1', 'fm@t.local'),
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

-- Setup runs as the database owner with no signed-in user.
select set_config('request.jwt.claims', '{}', true);

create temp table ctx (org uuid, org2 uuid, baler uuid, acre uuid, ramesh uuid, suresh uuid, j1 uuid, j2 uuid, loose uuid);
insert into ctx (org, org2) select
  (select id from public.organizations where slug = 'fleet-one'),
  (select id from public.organizations where slug = 'fleet-two');
update ctx set acre = (select id from public.billing_units u where u.organization_id = ctx.org and u.code = 'acre');
insert into public.machines (organization_id, category_id, name)
select org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'baler'), 'Baler 1' from ctx;
update ctx set baler = (select id from public.machines where name = 'Baler 1');
insert into public.customers (organization_id, name) select org, 'Ramesh' from ctx;
insert into public.customers (organization_id, name) select org, 'Suresh' from ctx;
update ctx set ramesh = (select id from public.customers where name = 'Ramesh'),
               suresh = (select id from public.customers where name = 'Suresh'),
               j1 = gen_random_uuid(), j2 = gen_random_uuid(), loose = gen_random_uuid();
-- Ramesh: two done jobs (₹3,000 + ₹1,200); Suresh: one booked job (not billed);
-- one done job typed by an operator with no customer (₹600).
insert into public.jobs (id, organization_id, customer_id, machine_id, unit_id, quantity, rate_paise, status)
select j1, org, ramesh, baler, acre, 2.5, 120000, 'done' from ctx;
insert into public.jobs (id, organization_id, customer_id, machine_id, unit_id, quantity, rate_paise, status)
select j2, org, ramesh, baler, acre, 1, 120000, 'done' from ctx;
insert into public.jobs (organization_id, customer_id, machine_id, unit_id, rate_paise)
select org, suresh, baler, acre, 120000 from ctx;
insert into public.jobs (id, organization_id, farmer_name, machine_id, unit_id, quantity, rate_paise, status)
select loose, org, 'Balwan', baler, acre, 0.5, 120000, 'done' from ctx;
grant select on ctx to authenticated;

insert into public.organization_members (organization_id, user_id, role)
select org, u, r from ctx, (values
  ('00000000-0000-4000-8000-0000000000f1'::uuid, 'fleet_manager'),
  ('00000000-0000-4000-8000-0000000000a7'::uuid, 'accountant')) v(u, r);

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select lives_ok(
  $$ insert into public.payments (organization_id, customer_id, amount_paise, mode) select org, ramesh, 200000, 'cash' from ctx $$,
  'accountant records ₹2,000 cash from Ramesh');
select lives_ok(
  $$ insert into public.payments (organization_id, job_id, amount_paise, mode) select org, j2, 50000, 'upi' from ctx $$,
  'a payment against a job');
select is((select customer_id from public.payments where amount_paise = 50000), (select ramesh from ctx),
  'the job''s customer is filled in');
select throws_ok(
  $$ insert into public.payments (organization_id, customer_id, job_id, amount_paise) select org, suresh, j1, 100 from ctx $$,
  '22023', null, 'customer must match the job''s customer');
select lives_ok(
  $$ insert into public.payments (organization_id, job_id, amount_paise) select org, loose, 60000 from ctx $$,
  'a payment against a job without a customer');
select throws_ok(
  $$ insert into public.payments (organization_id, amount_paise) select org, 100 from ctx $$,
  '23514', null, 'a payment needs a customer or a job');
select throws_ok(
  $$ insert into public.payments (organization_id, customer_id, amount_paise) select org, ramesh, 0 from ctx $$,
  '23514', null, 'amount must be more than zero');

select results_eq(
  $$ select billed_paise, paid_paise, balance_paise from public.receivables((select org from ctx))
     where customer_id = (select ramesh from ctx) $$,
  $$ values (420000::bigint, 250000::bigint, 170000::bigint) $$,
  'Ramesh: ₹4,200 billed − ₹2,500 paid = ₹1,700 due');
select is_empty(
  $$ select 1 from public.receivables((select org from ctx)) where customer_id = (select suresh from ctx) $$,
  'booked (not done) work is not billed');
select results_eq(
  $$ select billed_paise, balance_paise from public.receivables((select org from ctx)) where job_id = (select loose from ctx) $$,
  $$ values (60000::bigint, 0::bigint) $$,
  'a job without a customer is its own line, here fully paid');

select lives_ok(
  $$ update public.payments set voided_at = now() where amount_paise = 200000 $$, 'accountant voids a wrong payment');
select is(
  (select balance_paise from public.receivables((select org from ctx)) where customer_id = (select ramesh from ctx)),
  370000::bigint, 'voided payments are not counted');
select throws_ok($$ delete from public.payments $$, '42501', null, 'payments are never deleted');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
select is_empty($$ select id from public.payments $$, 'fleet manager does not see payments');
select is_empty($$ select * from public.receivables((select org from ctx)) $$, 'nor the dues list');
select throws_ok(
  $$ insert into public.payments (organization_id, customer_id, amount_paise) select org, ramesh, 100 from ctx $$,
  '42501', null, 'and cannot record payments');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty($$ select * from public.receivables((select org from ctx)) $$, 'another business sees no dues');
select throws_ok(
  $$ insert into public.payments (organization_id, customer_id, amount_paise) select org2, ramesh, 100 from ctx $$,
  '23503', null, 'cannot record a payment for another business''s customer');
reset role;

select * from finish();
rollback;
