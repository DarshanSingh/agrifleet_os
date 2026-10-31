-- pgTAP tests for migration 0002 (onboarding RPCs).
begin;
create extension if not exists pgtap with schema extensions;

select plan(37);

create function pg_temp.claims(uid uuid) returns void
language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text,
    true
  );
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@test.local', '{"full_name":"Owner A"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'c@test.local', '{"full_name":"Owner C"}'),
  ('00000000-0000-4000-8000-0000000000e5', 'e@test.local', '{"full_name":"Limit E"}');

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.create_organization(text,text,text,text,text)', 'execute'),
  'signed-in users can call create_organization'
);
select ok(
  not has_function_privilege('anon', 'public.create_organization(text,text,text,text,text)', 'execute'),
  'anon cannot call create_organization'
);
select ok(
  not has_function_privilege('anon', 'public.my_memberships()', 'execute'),
  'anon cannot call my_memberships'
);
select ok(
  not has_function_privilege('authenticated', 'private.slugify(text)', 'execute'),
  'private helpers are not callable by clients'
);
select is(
  (select prosecdef from pg_proc where oid = 'public.my_memberships()'::regprocedure),
  false,
  'my_memberships runs with the caller''s rights (RLS applies)'
);

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '', true);
set local role authenticated;
select throws_ok(
  $$ select public.create_organization('No User Co') $$,
  '42501', 'You must be signed in to create an organization',
  'creating an organization requires a signed-in user'
);
reset role;

-- ---------------------------------------------------------------------------
-- Happy path: A creates an organization
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;

select lives_ok(
  $$ select public.create_organization('  Maan Balers  ', null, 'hr', 'Jind', 'hi') $$,
  'owner can create an organization'
);

select results_eq(
  $$ select name, slug, state_code, district, default_locale, currency, timezone, status
     from public.organizations $$,
  $$ values ('Maan Balers'::text, 'maan-balers'::text, 'HR'::text, 'Jind'::text, 'hi'::text,
             'INR'::text, 'Asia/Kolkata'::text, 'active'::text) $$,
  'name is trimmed, slug generated, state upper-cased, INR/IST defaults applied'
);
select is(
  (select created_by from public.organizations where slug = 'maan-balers'),
  '00000000-0000-4000-8000-0000000000a1'::uuid,
  'created_by is the caller'
);
select results_eq(
  $$ select user_id, role, status from public.organization_members $$,
  $$ values ('00000000-0000-4000-8000-0000000000a1'::uuid, 'owner'::text, 'active'::text) $$,
  'the caller becomes the only, active owner'
);
select results_eq(
  $$ select action, entity_type, actor_user_id, metadata ->> 'slug' from public.audit_logs $$,
  $$ values ('organization.created'::text, 'organization'::text,
             '00000000-0000-4000-8000-0000000000a1'::uuid, 'maan-balers'::text) $$,
  'an audit entry records who created it'
);
select is(
  (select count(*) from public.audit_logs where metadata::text ~* '(@|\+91|phone|email)'),
  0::bigint,
  'audit metadata contains no contact details'
);
select results_eq(
  $$ select organization_name, slug, role, organization_status from public.my_memberships() $$,
  $$ values ('Maan Balers'::text, 'maan-balers'::text, 'owner'::text, 'active'::text) $$,
  'my_memberships lists the new organization with the owner role'
);

-- Slug handling
select is(
  (public.create_organization('Maan Balers')).slug ~ '^maan-balers-[0-9a-f]{6}$',
  true,
  'a duplicate name gets a unique suffixed slug'
);
select is(
  (public.create_organization('मान बेलर्स')).slug ~ '^org(-[0-9a-f]{6})?$',
  true,
  'a Devanagari-only name falls back to an org-based slug'
);
select is(
  (public.create_organization('Kristi Rakes', 'kristi-rakes')).slug,
  'kristi-rakes',
  'an explicit valid slug is used as-is'
);
select throws_ok(
  $$ select public.create_organization('Copy Rakes', 'kristi-rakes') $$,
  '23505', 'That web address is already taken. Try another.',
  'an explicit slug that is taken is rejected, not silently changed'
);
select throws_ok(
  $$ select public.create_organization('Bad Slug Co', 'Bad Slug!') $$,
  '22023', null,
  'an invalid explicit slug is rejected'
);

-- Validation
select throws_ok(
  $$ select public.create_organization(' A ') $$,
  '22023', 'Organization name must be 2 to 120 characters',
  'a one-letter name is rejected'
);
select throws_ok(
  $$ select public.create_organization(null) $$,
  '22023', null,
  'a missing name is rejected'
);
select throws_ok(
  $$ select public.create_organization(repeat('x', 121)) $$,
  '22023', null,
  'a name over 120 characters is rejected'
);
select throws_ok(
  $$ select public.create_organization('State Co', null, 'Haryana') $$,
  '22023', 'State code must be two letters, e.g. HR or PB',
  'a full state name instead of a code is rejected'
);
select throws_ok(
  $$ select public.create_organization('Lang Co', null, null, null, 'pa') $$,
  '22023', 'Language must be en or hi',
  'an unsupported language is rejected'
);

-- A failed call must leave nothing behind.
select is(
  (select count(*) from public.organizations where name in ('Copy Rakes', 'Bad Slug Co', 'State Co', 'Lang Co')),
  0::bigint,
  'failed calls create no organizations'
);
select is(
  (select count(*) from public.organization_members),
  4::bigint,
  'A owns exactly the four organizations created successfully'
);
select is(
  (select count(*) from public.audit_logs),
  4::bigint,
  'one audit entry per successful creation'
);
reset role;

-- ---------------------------------------------------------------------------
-- Isolation: C sees nothing of A's organizations
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;

select is_empty($$ select * from public.my_memberships() $$,
  'a user with no organizations gets an empty list');
select lives_ok($$ select public.create_organization('Punjab Harvesters', null, 'PB') $$,
  'a second tenant can create their own organization');
select results_eq(
  $$ select slug, role from public.my_memberships() $$,
  $$ values ('punjab-harvesters'::text, 'owner'::text) $$,
  'my_memberships shows only the caller''s organizations'
);
select is((select count(*) from public.organizations), 1::bigint,
  'tenant 2 sees only its own organization');
select is((select count(*) from public.audit_logs), 1::bigint,
  'tenant 2 sees only its own audit entry');
reset role;

-- ---------------------------------------------------------------------------
-- Per-user creation limit (5)
-- ---------------------------------------------------------------------------
select pg_temp.claims('00000000-0000-4000-8000-0000000000e5');
set local role authenticated;
select lives_ok(
  $$ select public.create_organization('Limit Co ' || g) from generate_series(1, 5) g $$,
  'a user can create up to five organizations'
);
select throws_ok(
  $$ select public.create_organization('Limit Co 6') $$,
  '54000', 'You have reached the limit of 5 organizations',
  'the sixth organization is refused'
);
reset role;

-- ---------------------------------------------------------------------------
-- Suspended memberships disappear from my_memberships
-- ---------------------------------------------------------------------------
insert into public.organization_members (organization_id, user_id, role)
select id, '00000000-0000-4000-8000-0000000000c2', 'operator'
from public.organizations where slug = 'maan-balers';

select pg_temp.claims('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is((select count(*) from public.my_memberships()), 2::bigint,
  'a user in two organizations sees both');
reset role;

update public.organization_members set status = 'suspended'
where user_id = '00000000-0000-4000-8000-0000000000c2'
  and organization_id = (select id from public.organizations where slug = 'maan-balers');

select pg_temp.claims('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select results_eq(
  $$ select slug from public.my_memberships() $$,
  array['punjab-harvesters'],
  'a suspended membership is not listed'
);
reset role;

-- ---------------------------------------------------------------------------
-- Client cannot spoof owner via the API surface
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from pg_proc
   where proname = 'create_organization'
     and pronamespace = 'public'::regnamespace
     and (proargnames && array['p_owner', 'p_user_id', 'p_created_by', 'p_role'])),
  0::bigint,
  'create_organization takes no owner, user or role argument'
);
select is(
  (select count(*) from public.organizations o
   join public.organization_members m on m.organization_id = o.id and m.role = 'owner'
   where m.user_id <> o.created_by),
  0::bigint,
  'every organization''s owner is the user who created it'
);

select * from finish();
rollback;
