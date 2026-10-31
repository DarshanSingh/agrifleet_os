-- pgTAP tests for migration 0001 (core tenancy).
-- Runs with `supabase test db` or scripts/db/test-plain-postgres.sh.
-- Everything happens inside one transaction and is rolled back.
begin;
create extension if not exists pgtap with schema extensions;

select plan(54);

-- ---------------------------------------------------------------------------
-- Helpers (temporary, dropped with the session)
-- ---------------------------------------------------------------------------
create function pg_temp.claims(uid uuid) returns void
language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text,
    true
  );
$$;

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------
select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'organizations', 'organizations exists');
select has_table('public', 'organization_members', 'organization_members exists');
select has_table('public', 'platform_admins', 'platform_admins exists');
select has_table('public', 'audit_logs', 'audit_logs exists');

select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity $$,
  'RLS is enabled on every public table'
);

select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace in ('private'::regnamespace, 'public'::regnamespace)
       and p.prosecdef
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') $$,
  'every SECURITY DEFINER function pins search_path'
);

select is_empty(
  $$ select table_name, privilege_type from information_schema.role_table_grants
     where grantee = 'anon' and table_schema = 'public' $$,
  'anon has no privileges on any public table'
);

select is_empty(
  $$ select table_name, privilege_type from information_schema.role_table_grants
     where grantee = 'authenticated' and table_schema = 'public'
       and privilege_type in ('INSERT', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER') $$,
  'authenticated cannot insert, delete or truncate any public table directly'
);

select ok(
  not has_function_privilege('authenticated', 'private.write_audit(uuid,text,text,uuid,jsonb)', 'execute'),
  'clients cannot call private.write_audit'
);

select ok(
  not has_schema_privilege('anon', 'private', 'usage'),
  'anon cannot use the private schema'
);

-- ---------------------------------------------------------------------------
-- Fixtures (as the migration owner, bypassing RLS)
--   org1: A owner, F fleet_manager, B operator
--   org2: C owner
--   D: no organization (platform admin later)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@test.local', '{"full_name":"Owner A","preferred_locale":"hi"}'),
  ('00000000-0000-4000-8000-0000000000b1', 'b@test.local', '{"full_name":"Operator B"}'),
  ('00000000-0000-4000-8000-0000000000f1', 'f@test.local', '{"full_name":"Manager F","preferred_locale":"xx"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'c@test.local', '{"full_name":"Owner C"}'),
  ('00000000-0000-4000-8000-0000000000d0', 'd@test.local', '{}');

select is(
  (select count(*) from public.profiles where id::text like '00000000-0000-4000-8000-0000000000%'),
  5::bigint,
  'a profile is created for every new auth user'
);
select is(
  (select preferred_locale from public.profiles where id = '00000000-0000-4000-8000-0000000000a1'),
  'hi',
  'profile takes preferred_locale from sign-up metadata'
);
select is(
  (select preferred_locale from public.profiles where id = '00000000-0000-4000-8000-0000000000f1'),
  'en',
  'an unsupported locale falls back to en'
);

insert into public.organizations (id, name, slug, state_code, created_by) values
  ('00000000-0000-4000-8000-000000000001', 'Maan Balers', 'maan-balers', 'HR', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-000000000002', 'Punjab Harvesters', 'punjab-harvesters', 'PB', '00000000-0000-4000-8000-0000000000c2');

insert into public.organization_members (organization_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', 'owner'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f1', 'fleet_manager'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'operator'),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000c2', 'owner');

select private.write_audit('00000000-0000-4000-8000-000000000001', 'organization.created', 'organization',
                           '00000000-0000-4000-8000-000000000001', '{}'::jsonb);
select private.write_audit('00000000-0000-4000-8000-000000000002', 'organization.created', 'organization',
                           '00000000-0000-4000-8000-000000000002', '{}'::jsonb);

-- ---------------------------------------------------------------------------
-- Constraints
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.organizations (name, slug) values ('Bad', 'Bad Slug!') $$,
  '23514', null, 'slug format is enforced'
);
select throws_ok(
  $$ insert into public.organizations (name, slug, currency) values ('X Co', 'x-co', 'USD') $$,
  '23514', null, 'currency is fixed to INR'
);
select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, role)
     values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000d0', 'super_admin') $$,
  '23514', null, 'super_admin is not a valid organization role'
);
select throws_ok(
  $$ update public.profiles set phone = '98765' where id = '00000000-0000-4000-8000-0000000000b1' $$,
  '23514', null, 'phone must be E.164'
);
select lives_ok(
  $$ update public.profiles set phone = '+919876543210' where id = '00000000-0000-4000-8000-0000000000b1' $$,
  'a valid Indian E.164 phone is accepted'
);
select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, role)
     values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'admin') $$,
  '23505', null, 'a user can hold only one membership per organization'
);

-- ---------------------------------------------------------------------------
-- Owner A (org1)
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;

select results_eq(
  $$ select slug from public.organizations order by slug $$,
  array['maan-balers'],
  'owner sees only their own organization'
);
select is(
  (select count(*) from public.organization_members),
  3::bigint,
  'owner sees the full roster of their organization only'
);
select results_eq(
  $$ select full_name from public.profiles order by full_name $$,
  array['Manager F', 'Operator B', 'Owner A'],
  'owner sees profiles of their members, not other tenants'
);
select results_eq(
  $$ select action from public.audit_logs $$,
  array['organization.created'],
  'owner sees only their organization''s audit trail'
);
select isnt_empty(
  $$ update public.organizations set name = 'Maan Balers & Rakes'
     where id = '00000000-0000-4000-8000-000000000001' returning id $$,
  'owner can rename their organization'
);
select is_empty(
  $$ update public.organizations set name = 'Hijacked'
     where id = '00000000-0000-4000-8000-000000000002' returning id $$,
  'owner cannot update another tenant''s organization'
);
select throws_ok(
  $$ update public.organizations set slug = 'new-slug'
     where id = '00000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'owner cannot change the slug directly'
);
select throws_ok(
  $$ update public.organizations set status = 'active'
     where id = '00000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'owner cannot change organization status directly'
);
select throws_ok(
  $$ insert into public.organizations (name, slug) values ('Direct Insert', 'direct-insert') $$,
  '42501', null, 'organizations cannot be inserted directly by clients'
);
select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, role)
     values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000d0', 'admin') $$,
  '42501', null, 'members cannot be inserted directly by clients'
);
select throws_ok(
  $$ update public.organization_members set role = 'owner'
     where user_id = '00000000-0000-4000-8000-0000000000b1' $$,
  '42501', null, 'roles cannot be changed directly by clients'
);
select throws_ok(
  $$ delete from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000b1' $$,
  '42501', null, 'members cannot be deleted directly by clients'
);
select throws_ok(
  $$ insert into public.audit_logs (organization_id, action, entity_type)
     values ('00000000-0000-4000-8000-000000000001', 'fake.entry', 'organization') $$,
  '42501', null, 'clients cannot write audit logs'
);
reset role;

-- ---------------------------------------------------------------------------
-- Fleet manager F (org1)
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;

select is((select count(*) from public.organization_members), 3::bigint,
  'fleet manager sees the roster');
select is_empty($$ select id from public.audit_logs $$,
  'fleet manager cannot read audit logs');
select is_empty(
  $$ update public.organizations set name = 'FM Rename'
     where id = '00000000-0000-4000-8000-000000000001' returning id $$,
  'fleet manager cannot edit organization settings'
);
reset role;

-- ---------------------------------------------------------------------------
-- Operator B (org1)
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;

select is((select count(*) from public.organizations), 1::bigint,
  'operator sees their organization');
select results_eq(
  $$ select role from public.organization_members $$,
  array['operator'],
  'operator sees only their own membership'
);
select results_eq(
  $$ select full_name from public.profiles $$,
  array['Operator B'],
  'operator sees only their own profile (no colleague phone numbers)'
);
select isnt_empty(
  $$ update public.profiles set full_name = 'Operator Bittu'
     where id = '00000000-0000-4000-8000-0000000000b1' returning id $$,
  'user can update their own profile'
);
select is_empty(
  $$ update public.profiles set full_name = 'Hacked'
     where id = '00000000-0000-4000-8000-0000000000a1' returning id $$,
  'user cannot update someone else''s profile'
);
reset role;

-- ---------------------------------------------------------------------------
-- Owner C (org2) — the other tenant
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;

select results_eq(
  $$ select slug from public.organizations $$,
  array['punjab-harvesters'],
  'tenant 2 sees only its own organization'
);
select is_empty(
  $$ select id from public.organization_members
     where organization_id = '00000000-0000-4000-8000-000000000001' $$,
  'tenant 2 cannot read tenant 1 members even when filtering by its organization_id'
);
select is_empty(
  $$ select id from public.profiles where id = '00000000-0000-4000-8000-0000000000a1' $$,
  'tenant 2 cannot read tenant 1 profiles by id'
);
reset role;

-- ---------------------------------------------------------------------------
-- Platform admin D — no implicit tenant access
-- ---------------------------------------------------------------------------
insert into public.platform_admins (user_id) values ('00000000-0000-4000-8000-0000000000d0');

select pg_temp.claims('00000000-0000-4000-8000-0000000000d0');
set local role authenticated;
select is((select count(*) from public.platform_admins), 1::bigint,
  'platform admin can see their own admin row');
select is_empty($$ select id from public.organizations $$,
  'platform admin status grants no tenant data access');
reset role;

select pg_temp.claims('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select is_empty($$ select user_id from public.platform_admins $$,
  'org owners cannot list platform admins');
reset role;

-- ---------------------------------------------------------------------------
-- Anonymous
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$ select id from public.organizations $$, '42501', null,
  'anon cannot read organizations');
reset role;

-- ---------------------------------------------------------------------------
-- Audit log is append-only even for privileged roles
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ update public.audit_logs set action = 'tampered.entry' $$,
  '42501', 'audit_logs is append-only', 'audit rows cannot be updated'
);
select throws_ok(
  $$ delete from public.audit_logs $$,
  '42501', 'audit_logs is append-only', 'audit rows cannot be deleted'
);

-- ---------------------------------------------------------------------------
-- Membership integrity
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ update public.organization_members set role = 'admin'
     where user_id = '00000000-0000-4000-8000-0000000000a1' $$,
  '23514', null, 'the last owner cannot be demoted'
);
select throws_ok(
  $$ delete from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000c2' $$,
  '23514', null, 'the last owner cannot be removed'
);
select throws_ok(
  $$ update public.organization_members set organization_id = '00000000-0000-4000-8000-000000000002'
     where user_id = '00000000-0000-4000-8000-0000000000b1' $$,
  '23514', null, 'a membership cannot be moved to another organization'
);

-- Suspended members lose access immediately.
update public.organization_members set status = 'suspended'
  where user_id = '00000000-0000-4000-8000-0000000000b1';
select pg_temp.claims('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select is_empty($$ select id from public.organizations $$,
  'a suspended member can no longer see the organization');
reset role;

select * from finish();
rollback;
