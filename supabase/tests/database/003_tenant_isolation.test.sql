-- pgTAP: adversarial tenant-isolation suite.
--
-- Two tenants are created through the real onboarding RPC. Users then try to
-- read, write, escalate and tamper across the boundary using every client-
-- reachable path. A second section adds structural guards that every FUTURE
-- table with an organization_id column must also satisfy, so new modules
-- (machines, jobs, fuel, ...) fail CI if they forget RLS, policies, an index
-- or the foreign key.
begin;
create extension if not exists pgtap with schema extensions;

select plan(46);

create function pg_temp.claims(uid uuid) returns void
language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text,
    true
  );
$$;

-- ---------------------------------------------------------------------------
-- Fixtures
--   org1 "Haryana Balers":   A owner, X admin, K accountant, O operator, Z operator
--   org2 "Punjab Harvesters": C owner, Y admin, Z operator (Z is in both)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@test.local'),
  ('00000000-0000-4000-8000-0000000000a9', 'x@test.local'),
  ('00000000-0000-4000-8000-0000000000a7', 'k@test.local'),
  ('00000000-0000-4000-8000-0000000000a0', 'o@test.local'),
  ('00000000-0000-4000-8000-0000000000c2', 'c@test.local'),
  ('00000000-0000-4000-8000-0000000000c9', 'y@test.local'),
  ('00000000-0000-4000-8000-0000000000ee', 'z@test.local');

update public.profiles set phone = '+919800000099' where id = '00000000-0000-4000-8000-0000000000ee';

select pg_temp.claims('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select public.create_organization('Haryana Balers', 'haryana-balers', 'HR');
reset role;

select pg_temp.claims('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select public.create_organization('Punjab Harvesters', 'punjab-harvesters', 'PB');
reset role;

create temp table ids as
select
  (select id from public.organizations where slug = 'haryana-balers')    as org1,
  (select id from public.organizations where slug = 'punjab-harvesters') as org2;
grant select on ids to authenticated;

insert into public.organization_members (organization_id, user_id, role)
select org1, u, r from ids, (values
  ('00000000-0000-4000-8000-0000000000a9'::uuid, 'admin'),
  ('00000000-0000-4000-8000-0000000000a7'::uuid, 'accountant'),
  ('00000000-0000-4000-8000-0000000000a0'::uuid, 'operator'),
  ('00000000-0000-4000-8000-0000000000ee'::uuid, 'operator')) v(u, r);

insert into public.organization_members (organization_id, user_id, role)
select org2, u, r from ids, (values
  ('00000000-0000-4000-8000-0000000000c9'::uuid, 'admin'),
  ('00000000-0000-4000-8000-0000000000ee'::uuid, 'operator')) v(u, r);

-- ===========================================================================
-- 1. Admin X of org1 attacks org2
-- ===========================================================================
select pg_temp.claims('00000000-0000-4000-8000-0000000000a9');
set local role authenticated;

select is_empty(
  $$ select id from public.organizations where id = (select org2 from ids) $$,
  'admin cannot read another tenant''s organization by id');
select is_empty(
  $$ select id from public.organization_members where organization_id = (select org2 from ids) $$,
  'admin cannot read another tenant''s roster by spoofing organization_id');
select is_empty(
  $$ select id from public.audit_logs where organization_id = (select org2 from ids) $$,
  'admin cannot read another tenant''s audit trail');
select is_empty(
  $$ select id from public.profiles where id = '00000000-0000-4000-8000-0000000000c9' $$,
  'admin cannot read a profile that exists only in another tenant');
select is_empty(
  $$ update public.organizations set name = 'Taken Over' where id = (select org2 from ids) returning id $$,
  'admin cannot rename another tenant');
-- An UPDATE with no WHERE clause at all.
update public.organizations set district = 'Mass Update';
select is(
  private.has_role((select org2 from ids), array['owner', 'admin']),
  false,
  'calling the RLS helper directly reveals no role in another tenant');
select is(
  private.is_member((select org2 from ids)),
  false,
  'calling is_member directly for another tenant returns false');
select throws_ok(
  $$ select private.write_audit((select org2 from ids), 'fake.entry', 'organization', null, '{}') $$,
  '42501', null,
  'admin cannot forge audit entries through the private writer');

-- ===========================================================================
-- 2. Role self-escalation inside org1
-- ===========================================================================
select throws_ok(
  $$ update public.organization_members set role = 'owner'
     where user_id = '00000000-0000-4000-8000-0000000000a9' $$,
  '42501', null, 'admin cannot promote themselves to owner');
select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, role)
     select org1, '00000000-0000-4000-8000-0000000000c9', 'owner' from ids $$,
  '42501', null, 'admin cannot add an outsider as owner');
select throws_ok(
  $$ delete from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000a1' $$,
  '42501', null, 'admin cannot remove the owner');
select throws_ok(
  $$ update public.organizations set created_by = '00000000-0000-4000-8000-0000000000a9'
     where id = (select org1 from ids) $$,
  '42501', null, 'admin cannot rewrite created_by');
select throws_ok(
  $$ update public.organizations set status = 'suspended' where id = (select org1 from ids) $$,
  '42501', null, 'admin cannot change tenant status');
select throws_ok(
  $$ insert into public.platform_admins (user_id) values ('00000000-0000-4000-8000-0000000000a9') $$,
  '42501', null, 'nobody can make themselves a platform admin');
reset role;

select results_eq(
  $$ select slug, coalesce(district, '-') from public.organizations order by slug $$,
  $$ values ('haryana-balers'::text, 'Mass Update'::text), ('punjab-harvesters'::text, '-'::text) $$,
  'an UPDATE without WHERE changed only the admin''s own tenant');

-- Operator O tries the same.
select pg_temp.claims('00000000-0000-4000-8000-0000000000a0');
set local role authenticated;
select throws_ok(
  $$ update public.organization_members set status = 'active', role = 'admin'
     where user_id = '00000000-0000-4000-8000-0000000000a0' $$,
  '42501', null, 'operator cannot change their own role');
select is_empty(
  $$ update public.organizations set name = 'Operator Rename' where id = (select org1 from ids) returning id $$,
  'operator cannot edit organization settings');
select throws_ok(
  $$ update public.profiles set id = '00000000-0000-4000-8000-0000000000a1'
     where id = '00000000-0000-4000-8000-0000000000a0' $$,
  '42501', null, 'a user cannot re-key their profile to impersonate someone');
reset role;

-- Accountant K
select pg_temp.claims('00000000-0000-4000-8000-0000000000a7');
set local role authenticated;
select results_eq(
  $$ select role from public.organization_members $$,
  array['accountant'],
  'accountant sees only their own membership (no roster or phone numbers)');
select is_empty(
  $$ select id from public.audit_logs $$,
  'accountant cannot read the audit trail');
reset role;

-- ===========================================================================
-- 3. Dual-membership leakage: Z is an operator in both tenants
-- ===========================================================================
select pg_temp.claims('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select results_eq(
  $$ select organization_id from public.organization_members
     where user_id = '00000000-0000-4000-8000-0000000000ee' $$,
  $$ select org1 from ids $$,
  'owner of org1 sees only the org1 membership of a shared user, not their other employer');
reset role;

select pg_temp.claims('00000000-0000-4000-8000-0000000000ee');
set local role authenticated;
select is(
  (select count(*) from public.my_memberships()),
  2::bigint,
  'the shared user sees both of their own organizations');
select is(
  (select count(*) from public.organization_members),
  2::bigint,
  'the shared user sees only their own two membership rows, no colleagues');
reset role;

-- ===========================================================================
-- 4. Audit log tampering
-- ===========================================================================
select pg_temp.claims('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select throws_ok($$ update public.audit_logs set action = 'nothing.happened' $$,
  '42501', null, 'owner cannot edit audit entries');
select throws_ok($$ delete from public.audit_logs $$,
  '42501', null, 'owner cannot delete audit entries');
select throws_ok($$ truncate public.audit_logs $$,
  '42501', null, 'owner cannot truncate the audit log');
reset role;

select throws_ok($$ truncate public.audit_logs $$,
  '42501', 'audit_logs is append-only',
  'even the database owner cannot truncate the audit log');

-- ===========================================================================
-- 5. Suspension and multi-owner edge cases
-- ===========================================================================
insert into public.organization_members (organization_id, user_id, role)
select org1, '00000000-0000-4000-8000-0000000000c2', 'owner' from ids;

select lives_ok(
  $$ update public.organization_members set status = 'suspended'
     where user_id = '00000000-0000-4000-8000-0000000000c2'
       and organization_id = (select org1 from ids) $$,
  'a second owner can be suspended while another owner remains');

select pg_temp.claims('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty(
  $$ update public.organizations set name = 'Suspended Edit' where id = (select org1 from ids) returning id $$,
  'a suspended owner can no longer edit that tenant');
select isnt_empty(
  $$ update public.organizations set district = 'Ludhiana' where id = (select org2 from ids) returning id $$,
  'suspension in one tenant does not affect the user''s own other tenant');
reset role;

-- ===========================================================================
-- 6. Anonymous and missing-identity requests
-- ===========================================================================
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$ select * from public.my_memberships() $$, '42501', null,
  'anon cannot list memberships');
select throws_ok($$ select public.create_organization('Anon Co') $$, '42501', null,
  'anon cannot create organizations');
select throws_ok($$ select id from public.profiles $$, '42501', null,
  'anon cannot read profiles');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select is_empty($$ select id from public.organizations $$,
  'a token without a subject sees no organizations');
select is_empty($$ select id from public.profiles $$,
  'a token without a subject sees no profiles');
reset role;

-- ===========================================================================
-- 7. Structural guards for every current AND future table
-- ===========================================================================
create temp view org_tables as
select c.oid, c.relname
from pg_class c
join pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id' and not a.attisdropped
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r';

select isnt_empty($$ select relname from org_tables $$,
  'guard sanity: tenant-scoped tables were found');

select is_empty(
  $$ select t.relname from org_tables t join pg_class c on c.oid = t.oid where not c.relrowsecurity $$,
  'every table with organization_id has RLS enabled');

select is_empty(
  $$ select t.relname from org_tables t
     where not exists (
       select 1 from pg_policies p
       where p.schemaname = 'public' and p.tablename = t.relname
         and p.cmd in ('SELECT', 'ALL')
         and p.qual ~ '(is_member|has_role)\(') $$,
  'every table with organization_id has a SELECT policy built on is_member/has_role');

select is_empty(
  $$ select t.relname from org_tables t
     where not exists (
       select 1 from pg_constraint k
       join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
       where k.conrelid = t.oid and k.contype = 'f'
         and k.confrelid = 'public.organizations'::regclass
         and a.attname = 'organization_id') $$,
  'every organization_id has a foreign key to organizations');

select is_empty(
  $$ select t.relname from org_tables t
     where not exists (
       select 1 from pg_index i
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
       where i.indrelid = t.oid and a.attname = 'organization_id') $$,
  'every organization_id is the leading column of an index');

select is_empty(
  $$ select t.relname from org_tables t
     join pg_attribute a on a.attrelid = t.oid and a.attname = 'organization_id'
     where not a.attnotnull and t.relname <> 'audit_logs' $$,
  'organization_id is NOT NULL everywhere (audit_logs excepted for platform events)');

select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public'
       and (coalesce(qual, '') ~ '^\(?true\)?$' or coalesce(with_check, '') ~ '^\(?true\)?$') $$,
  'no policy is a blanket USING (true) / WITH CHECK (true)');

select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public' and 'anon' = any (roles) $$,
  'no policy grants anything to anon');

select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public' and 'public' = any (roles) $$,
  'no policy applies to PUBLIC (every policy names its role)');

select is_empty(
  $$ select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon can execute no function in the public schema');

select is_empty(
  $$ select table_name from information_schema.role_table_grants
     where grantee = 'authenticated' and table_schema = 'public'
       and privilege_type = 'UPDATE'
       and table_name in ('organization_members', 'audit_logs', 'platform_admins') $$,
  'no table-wide UPDATE on membership, audit or admin tables');

select * from finish();
rollback;
