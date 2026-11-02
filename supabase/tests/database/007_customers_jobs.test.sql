-- pgTAP tests for migration 0007 (customers and jobs).
begin;
create extension if not exists pgtap with schema extensions;

select plan(44);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'owner@t.local'),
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

create temp table ctx (
  org uuid, org2 uuid, bale2 uuid, mach2 uuid, baler uuid, bale uuid, acre uuid, cust uuid, job1 uuid, opjob uuid, cat uuid
);
insert into ctx (org, org2) select
  (select id from public.organizations where slug = 'fleet-one'),
  (select id from public.organizations where slug = 'fleet-two');
update ctx set
  bale = (select id from public.billing_units u where u.organization_id = ctx.org and u.code = 'bale'),
  acre = (select id from public.billing_units u where u.organization_id = ctx.org and u.code = 'acre'),
  cat  = (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'baler'),
  bale2 = (select id from public.billing_units u where u.organization_id = ctx.org2 and u.code = 'bale');
insert into public.machines (organization_id, category_id, name, default_unit_id, default_rate_paise)
select org, cat, 'Baler 1', bale, 4500 from ctx;
update ctx set baler = (select id from public.machines where name = 'Baler 1');
insert into public.machines (organization_id, category_id, name)
select org2, (select id from public.machine_categories c where c.organization_id = ctx.org2 and c.code = 'rake'), 'Rake Two' from ctx;
update ctx set mach2 = (select id from public.machines where name = 'Rake Two');
update ctx set job1 = gen_random_uuid(), opjob = gen_random_uuid();
grant select, update on ctx to authenticated;

insert into public.organization_members (organization_id, user_id, role)
select org, u, r from ctx, (values
  ('00000000-0000-4000-8000-0000000000b1'::uuid, 'operator'),
  ('00000000-0000-4000-8000-0000000000b2'::uuid, 'operator'),
  ('00000000-0000-4000-8000-0000000000a7'::uuid, 'accountant')) v(u, r);

-- ---------------------------------------------------------------------------
-- Customers (owner)
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok(
  $$ insert into public.customers (organization_id, name, phone, village)
     select org, 'Ramesh Kumar', '+919812345678', 'Sathan' from ctx $$,
  'owner adds a customer');
update ctx set cust = (select id from public.customers where name = 'Ramesh Kumar');
select throws_ok(
  $$ insert into public.customers (organization_id, name, phone) select org, 'Other', '+919812345678' from ctx $$,
  '23505', null, 'one phone number per customer in a business');
select throws_ok(
  $$ insert into public.customers (organization_id, name, phone) select org, 'Bad', '9812345678' from ctx $$,
  '23514', null, 'phone must be normalised to +91');

-- ---------------------------------------------------------------------------
-- Jobs (owner)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.jobs (id, organization_id, customer_id, machine_id, operator_id)
     select job1, org, cust, baler, '00000000-0000-4000-8000-0000000000b1' from ctx $$,
  'owner books a job for a customer and assigns an operator');
select is((select unit_id from public.jobs, ctx where jobs.id = ctx.job1), (select bale from ctx),
  'unit defaults to the machine''s unit');
select is((select rate_paise from public.jobs, ctx where jobs.id = ctx.job1), 4500::bigint,
  'rate defaults to the machine''s rate');
select is((select farmer_name || '|' || farmer_phone || '|' || village from public.jobs, ctx where jobs.id = ctx.job1),
  'Ramesh Kumar|+919812345678|Sathan', 'customer details are copied onto the job');
select is((select status from public.jobs, ctx where jobs.id = ctx.job1), 'booked', 'new jobs are booked');
select throws_ok(
  $$ insert into public.jobs (id, organization_id, customer_id, machine_id) select job1, org, cust, baler from ctx $$,
  '23505', null, 're-sending the same job id is rejected (idempotent offline sync)');
select throws_ok(
  $$ insert into public.jobs (organization_id, machine_id) select org, baler from ctx $$,
  '23514', null, 'a job needs a customer or a farmer name');
select throws_ok(
  $$ insert into public.jobs (organization_id, farmer_name, machine_id, status) select org, 'Suresh', baler, 'done' from ctx $$,
  '23514', null, 'a done job needs a quantity');
select throws_ok(
  $$ insert into public.jobs (organization_id, farmer_name, machine_id, amount_paise) select org, 'Suresh', baler, 1 from ctx $$,
  '428C9', null, 'amount cannot be written by clients');
select lives_ok(
  $$ insert into public.jobs (organization_id, farmer_name, machine_id, unit_id, quantity, rate_paise, status)
     select org, 'Suresh', baler, acre, 2.5, 120000, 'done' from ctx $$,
  'owner can charge a different unit and rate');
select is((select amount_paise from public.jobs where farmer_name = 'Suresh'), 300000::bigint,
  'amount = quantity x rate (2.5 acre x ₹1,200 = ₹3,000)');
select isnt((select completed_at from public.jobs where farmer_name = 'Suresh'), null,
  'completed_at is set when a job is done');
select is((select rate_paise from public.jobs where farmer_name = 'Suresh'), 120000::bigint,
  'no default rate is applied when the unit differs from the machine''s');
select throws_ok(
  $$ delete from public.jobs $$, '42501', null, 'jobs are cancelled, never deleted');
reset role;

-- ---------------------------------------------------------------------------
-- Operator
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select is_empty($$ select id from public.customers $$, 'operators don''t see the customer list');
select results_eq($$ select farmer_name from public.jobs $$, array['Ramesh Kumar'],
  'operator sees only the job assigned to them');
select lives_ok(
  $$ insert into public.jobs (id, organization_id, farmer_name, village, machine_id, operator_id, quantity, bale_count, status, client_created_at)
     select opjob, org, 'Balwan', 'Pillukhera', baler, '00000000-0000-4000-8000-0000000000b1', 120, 120, 'done', now() - interval '2 hours'
     from ctx $$,
  'operator logs their own finished work (offline id, offline time)');
select is((select rate_paise from public.jobs, ctx where jobs.id = ctx.opjob), 4500::bigint,
  'operator work gets the machine''s default rate');
select is((select amount_paise from public.jobs, ctx where jobs.id = ctx.opjob), 540000::bigint,
  '120 bales x ₹45 = ₹5,400');
select throws_ok(
  $$ insert into public.jobs (organization_id, farmer_name, machine_id, operator_id, rate_paise)
     select org, 'Cheap', baler, '00000000-0000-4000-8000-0000000000b1', 100 from ctx $$,
  '42501', null, 'operators cannot set their own rate');
select throws_ok(
  $$ insert into public.jobs (organization_id, farmer_name, machine_id, operator_id)
     select org, 'For op2', baler, '00000000-0000-4000-8000-0000000000b2' from ctx $$,
  '42501', null, 'operators cannot log work for someone else');
select throws_ok(
  $$ insert into public.jobs (organization_id, customer_id, machine_id, operator_id)
     select org, cust, baler, '00000000-0000-4000-8000-0000000000b1' from ctx $$,
  '42501', null, 'operators cannot link customers');
select lives_ok(
  $$ update public.jobs set status = 'in_progress' from ctx where jobs.id = ctx.job1 $$,
  'operator starts their assigned job');
select isnt((select started_at from public.jobs, ctx where jobs.id = ctx.job1), null, 'started_at is recorded');
select throws_ok(
  $$ update public.jobs set rate_paise = 1 from ctx where jobs.id = ctx.job1 $$,
  '42501', null, 'operator cannot change the rate');
select throws_ok(
  $$ update public.jobs set status = 'cancelled' from ctx where jobs.id = ctx.job1 $$,
  '42501', null, 'operator cannot cancel');
select lives_ok(
  $$ update public.jobs set status = 'done', quantity = 80, bale_count = 80 from ctx where jobs.id = ctx.job1 $$,
  'operator finishes the job with a quantity');
select throws_ok(
  $$ update public.jobs set quantity = 800 from ctx where jobs.id = ctx.job1 $$,
  '42501', null, 'operator cannot change a finished job');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000b2');
set local role authenticated;
select is_empty($$ select id from public.jobs $$, 'another operator sees none of these jobs');
select is_empty($$ update public.jobs set quantity = 1 returning id $$, 'and cannot change them');
reset role;

-- ---------------------------------------------------------------------------
-- Accountant: read only
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select is((select count(*)::int from public.jobs), 3, 'accountant sees every job');
select is((select sum(amount_paise)::bigint from public.jobs), 300000::bigint + 540000 + 360000,
  'accountant sees the amounts');
select is_empty($$ update public.jobs set rate_paise = 1 returning id $$, 'accountant cannot change jobs');
select throws_ok(
  $$ insert into public.customers (organization_id, name) select org, 'Acct cust' from ctx $$,
  '42501', null, 'accountant cannot add customers');
reset role;

-- ---------------------------------------------------------------------------
-- Owner corrects a finished job; other tenant is isolated
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok(
  $$ update public.jobs set quantity = 82 from ctx where jobs.id = ctx.job1 $$,
  'owner can correct a finished job');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty($$ select id from public.jobs, ctx where organization_id = ctx.org $$,
  'another business sees none of our jobs');
select is_empty($$ select id from public.customers, ctx where organization_id = ctx.org $$,
  'another business sees none of our customers');
select throws_ok(
  $$ insert into public.jobs (organization_id, farmer_name, machine_id, unit_id)
     select org2, 'Borrowed', baler, bale2 from ctx $$,
  '23503', null, 'cannot use another business''s machine, even with its id');
select throws_ok(
  $$ insert into public.jobs (organization_id, customer_id, machine_id, unit_id)
     select org2, cust, mach2, bale2 from ctx $$,
  '23503', null, 'cannot use another business''s customer');
reset role;

-- ---------------------------------------------------------------------------
-- Removing an operator keeps their jobs
-- ---------------------------------------------------------------------------
delete from public.organization_members
where user_id = '00000000-0000-4000-8000-0000000000b1';
select is((select count(*)::int from public.jobs, ctx where organization_id = ctx.org and operator_id is null
           and jobs.id in (ctx.job1, ctx.opjob)), 2,
  'removed operator''s jobs stay, unassigned');

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select id from public.audit_logs where entity_type in ('job', 'customer')
     and metadata::text ~* '(ramesh|9812345678|sathan|balwan)' $$,
  'audit metadata holds no names, phones or villages');

select * from finish();
rollback;
