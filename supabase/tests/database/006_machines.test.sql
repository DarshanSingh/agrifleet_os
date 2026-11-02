-- pgTAP tests for migration 0006 (machines, categories, billing units).
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@t.local'),
  ('00000000-0000-4000-8000-0000000000f1', 'f@t.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'o@t.local'),
  ('00000000-0000-4000-8000-0000000000a7', 'k@t.local'),
  ('00000000-0000-4000-8000-0000000000c2', 'c@t.local');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select public.create_organization('Fleet One', 'fleet-one', 'HR');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select public.create_organization('Fleet Two', 'fleet-two', 'PB');
reset role;

create temp table ctx as select
  (select id from public.organizations where slug = 'fleet-one') as org,
  (select id from public.organizations where slug = 'fleet-two') as org2;
alter table ctx add column rake1 uuid;
update ctx set rake1 = (select c.id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'rake');
grant select on ctx to authenticated;

insert into public.organization_members (organization_id, user_id, role)
select org, u, r from ctx, (values
  ('00000000-0000-4000-8000-0000000000f1'::uuid, 'fleet_manager'),
  ('00000000-0000-4000-8000-0000000000b1'::uuid, 'operator'),
  ('00000000-0000-4000-8000-0000000000a7'::uuid, 'accountant')) v(u, r);

-- ---------------------------------------------------------------------------
-- Defaults
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select code from public.machine_categories, ctx where organization_id = ctx.org order by code $$,
  array['baler', 'combine', 'jcb', 'other', 'rake', 'rotavator', 'tractor'],
  'a new business gets the built-in machine categories');
select results_eq(
  $$ select code from public.billing_units, ctx where organization_id = ctx.org order by code $$,
  array['acre', 'bale', 'day', 'hour', 'tonne', 'trip'],
  'a new business gets the built-in billing units');

-- ---------------------------------------------------------------------------
-- Owner adds a baler charged per bale
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok(
  $$ insert into public.machines (organization_id, category_id, name, registration_no, default_unit_id, default_rate_paise)
     select ctx.org,
            (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'baler'),
            'Baler 1', 'HR56A1234',
            (select id from public.billing_units u where u.organization_id = ctx.org and u.code = 'bale'),
            4500
     from ctx $$,
  'owner adds a machine with a default rate per bale');
select is(
  (select created_by from public.machines where name = 'Baler 1'),
  '00000000-0000-4000-8000-0000000000a1'::uuid,
  'created_by is the caller, not client-supplied');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'rake'), 'baler 1'
     from ctx $$,
  '23505', null, 'machine names are unique per business, ignoring case');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name, default_rate_paise)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'rake'), 'Rake 1', 1000
     from ctx $$,
  '23514', null, 'a rate needs a unit');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name, registration_no)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'rake'), 'Rake 2', 'hr 56'
     from ctx $$,
  '23514', null, 'registration must be normalised (uppercase letters and digits)');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name, created_by)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'rake'), 'Rake 3',
            '00000000-0000-4000-8000-0000000000c2'
     from ctx $$,
  '42501', null, 'created_by cannot be supplied by the client');
select throws_ok(
  $$ update public.machines set organization_id = (select org2 from ctx) where name = 'Baler 1' $$,
  '42501', null, 'a machine cannot be moved to another business');
select throws_ok(
  $$ delete from public.machines where name = 'Baler 1' $$,
  '42501', null, 'machines are retired, never deleted');
select lives_ok(
  $$ update public.machines set status = 'in_repair' where name = 'Baler 1' $$,
  'owner marks the baler as in repair');

select lives_ok(
  $$ insert into public.machine_categories (organization_id, name) select org, 'Super seeder' from ctx $$,
  'owner adds a custom category');
select throws_ok(
  $$ insert into public.machine_categories (organization_id, name) select org, '  super SEEDER ' from ctx $$,
  '23505', null, 'custom category names are unique per business, ignoring case and spaces');
select throws_ok(
  $$ insert into public.machine_categories (organization_id, code, name) select org, 'baler', 'x' from ctx $$,
  '42501', null, 'clients cannot create built-in coded categories');
select lives_ok(
  $$ insert into public.billing_units (organization_id, name) select org, 'Killa' from ctx $$,
  'owner adds a custom unit');
reset role;

-- ---------------------------------------------------------------------------
-- Other roles
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
select lives_ok(
  $$ update public.machines set status = 'active' where name = 'Baler 1' $$,
  'fleet manager can edit machines');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select results_eq($$ select name from public.machines $$, array['Baler 1'], 'operator can see machines');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org and c.code = 'rake'), 'Op Rake'
     from ctx $$,
  '42501', null, 'operator cannot add machines');
select is_empty($$ update public.machines set status = 'retired' returning id $$,
  'operator cannot change machines');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select is_empty($$ update public.machines set default_rate_paise = 1 returning id $$,
  'accountant cannot change machine rates');
reset role;

-- ---------------------------------------------------------------------------
-- Other tenant
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty($$ select id from public.machines, ctx where organization_id = ctx.org $$,
  'another business sees none of our machines');
select is_empty($$ select id from public.machine_categories, ctx where organization_id = ctx.org $$,
  'another business sees none of our categories');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org2 and c.code = 'rake'), 'Sneaky'
     from ctx $$,
  '42501', null, 'cannot add a machine to another business');
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name)
     select ctx.org2, ctx.rake1, 'Borrowed' from ctx $$,
  '23503', null, 'even with a leaked id, another business''s category cannot be used (composite FK)');
select is_empty($$ update public.machines set name = 'Hijacked' returning id $$,
  'cannot edit another business''s machines');
reset role;

-- Category from another org even when the attacker can see the id: blocked by the FK.
select throws_ok(
  $$ insert into public.machines (organization_id, category_id, name)
     select ctx.org, (select id from public.machine_categories c where c.organization_id = ctx.org2 and c.code = 'baler'), 'Cross'
     from ctx $$,
  '23503', null, 'a machine can only use a category of its own business');

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select action from public.audit_logs, ctx where organization_id = ctx.org and entity_type = 'machine'
     order by action $$,
  array['machine.created', 'machine.status_changed', 'machine.status_changed'],
  'machine creation and status changes are audited');
select is_empty(
  $$ select id from public.audit_logs where entity_type = 'machine' and metadata::text ~* '(baler 1|HR56)' $$,
  'audit metadata holds no names or registration numbers');

-- Existing organizations were backfilled by the migration.
select is(
  (select count(*)::int from public.organizations o
   where not exists (select 1 from public.billing_units u where u.organization_id = o.id and u.code = 'acre')),
  0, 'every organization has the default units');
select is(
  (select count(*)::int from public.machines), 1, 'only the one valid machine was created');

select * from finish();
rollback;
