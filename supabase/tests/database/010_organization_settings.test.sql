-- pgTAP tests for business settings (migration 0001 grants + 0011 audit).
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'owner@t.local'),
  ('00000000-0000-4000-8000-0000000000f1', 'fm@t.local'),
  ('00000000-0000-4000-8000-0000000000c2', 'other@t.local');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select public.create_organization('Fleet One', 'fleet-one', 'HR');
reset role;
insert into public.organization_members (organization_id, user_id, role)
select id, '00000000-0000-4000-8000-0000000000f1', 'fleet_manager' from public.organizations where slug = 'fleet-one';

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok(
  $$ update public.organizations set name = 'Maan Balers', district = 'Jind', default_locale = 'en' where slug = 'fleet-one' $$,
  'owner updates the business details');
select throws_ok(
  $$ update public.organizations set slug = 'new-slug' where slug = 'fleet-one' $$,
  '42501', null, 'the web address cannot be changed');
select throws_ok(
  $$ update public.organizations set status = 'active' where slug = 'fleet-one' $$,
  '42501', null, 'status is not editable by the business');
reset role;

select is(
  (select metadata->'fields' from public.audit_logs where action = 'organization.updated'),
  '["name", "district", "default_locale"]'::jsonb,
  'the audit log names the changed fields');
select is_empty(
  $$ select id from public.audit_logs where action = 'organization.updated' and metadata::text ~* '(maan|jind)' $$,
  'but never their values');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
select is_empty($$ update public.organizations set name = 'FM rename' returning id $$,
  'a fleet manager cannot change business details');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty($$ update public.organizations set name = 'Hijack' where slug = 'fleet-one' returning id $$,
  'another business cannot change them');
reset role;

select * from finish();
rollback;
