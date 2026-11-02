-- pgTAP tests for migration 0004 (team invitations and member management).
begin;
create extension if not exists pgtap with schema extensions;

select plan(44);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Users: A owner, X admin, F fleet manager, O1 operator (joins by invite),
-- C owner of another tenant, N newcomer, Z second owner candidate.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@t.local'),
  ('00000000-0000-4000-8000-0000000000a9', 'x@t.local'),
  ('00000000-0000-4000-8000-0000000000f1', 'f@t.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'o1@t.local'),
  ('00000000-0000-4000-8000-0000000000c2', 'c@t.local'),
  ('00000000-0000-4000-8000-0000000000e1', 'n@t.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'z@t.local');
update public.profiles set full_name = 'Owner A' where id = '00000000-0000-4000-8000-0000000000a1';
update public.profiles set full_name = 'Operator One', phone = '+919800000001' where id = '00000000-0000-4000-8000-0000000000b1';

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select public.create_organization('Team Balers', 'team-balers', 'HR');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select public.create_organization('Other Co', 'other-co', 'PB');
reset role;

create temp table ctx as select
  (select id from public.organizations where slug = 'team-balers') as org,
  (select id from public.organizations where slug = 'other-co') as org2;
create temp table tokens (name text primary key, token text, id uuid);
grant select, insert, update on ctx, tokens to authenticated;

insert into public.organization_members (organization_id, user_id, role)
select org, '00000000-0000-4000-8000-0000000000a9'::uuid, 'admin' from ctx union all
select org, '00000000-0000-4000-8000-0000000000f1'::uuid, 'fleet_manager' from ctx;

-- ---------------------------------------------------------------------------
-- Structure and privileges
-- ---------------------------------------------------------------------------
select has_table('public', 'organization_invitations', 'invitations table exists');
select is_empty(
  $$ select column_name from information_schema.column_privileges
     where table_name = 'organization_invitations' and grantee = 'authenticated'
       and column_name = 'token_hash' $$,
  'clients can never read token hashes');
select ok(not has_function_privilege('anon', 'public.accept_invitation(text)', 'execute'),
  'anon cannot accept invitations');

-- ---------------------------------------------------------------------------
-- Creating invitations
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
insert into tokens select 'op', token, invitation_id
  from public.create_invitation((select org from ctx), 'operator', 'Ramesh, baler driver');
select matches((select token from tokens where name = 'op'), '^[0-9a-f]{64}$',
  'token is 64 random hex characters');
insert into tokens select 'admin', token, invitation_id
  from public.create_invitation((select org from ctx), 'admin', null);
select ok(true, 'owner can invite an admin');
select results_eq(
  $$ select role, label from public.organization_invitations order by role $$,
  $$ values ('admin'::text, null::text), ('operator'::text, 'Ramesh, baler driver'::text) $$,
  'owner sees open invitations with labels');
select throws_ok(
  $$ select public.create_invitation((select org2 from ctx), 'operator') $$,
  '42501', null, 'cannot invite into another tenant');
select throws_ok(
  $$ select public.create_invitation((select org from ctx), 'owner', repeat('x', 81)) $$,
  '22023', null, 'label longer than 80 characters is rejected');
reset role;

select is(
  (select count(*)::int from tokens t
     join public.organization_invitations i on i.token_hash = private.hash_token(t.token)
   where t.name in ('op', 'admin')),
  2, 'only hashes are stored and they match the issued tokens');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a9');
set local role authenticated;
select throws_ok(
  $$ select public.create_invitation((select org from ctx), 'admin') $$,
  '42501', null, 'admin cannot invite another admin');
select throws_ok(
  $$ select public.create_invitation((select org from ctx), 'owner') $$,
  '42501', null, 'admin cannot invite an owner');
insert into tokens select 'acct', token, invitation_id
  from public.create_invitation((select org from ctx), 'accountant');
select ok(true, 'admin can invite an accountant');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000f1');
set local role authenticated;
select throws_ok(
  $$ select public.create_invitation((select org from ctx), 'operator') $$,
  '42501', null, 'fleet manager cannot invite');
select is_empty($$ select id from public.organization_invitations $$,
  'fleet manager cannot list invitations');
reset role;

-- ---------------------------------------------------------------------------
-- Preview and accept
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select results_eq(
  $$ select organization_name, role, status from public.invitation_preview((select token from tokens where name = 'op')) $$,
  $$ values ('Team Balers'::text, 'operator'::text, 'valid'::text) $$,
  'invitee can preview the business and role');
select is_empty($$ select * from public.invitation_preview('0000') $$,
  'a wrong token reveals nothing');
select results_eq(
  $$ select slug, role from public.accept_invitation((select token from tokens where name = 'op')) $$,
  $$ values ('team-balers'::text, 'operator'::text) $$,
  'invitee joins with the invited role');
select results_eq(
  $$ select slug, role from public.my_memberships() $$,
  $$ values ('team-balers'::text, 'operator'::text) $$,
  'the new member sees the business');
select throws_ok(
  $$ select public.accept_invitation((select token from tokens where name = 'op')) $$,
  'P0002', null, 'a used link cannot be used again');
select throws_ok(
  $$ select public.accept_invitation((select token from tokens where name = 'acct')) $$,
  '23505', null, 'an existing member cannot join twice');
select is_empty($$ select id from public.organization_invitations $$,
  'an operator cannot list invitations');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
set local role authenticated;
select results_eq(
  $$ select status from public.invitation_preview((select token from tokens where name = 'op')) $$,
  array['used'], 'preview shows a used link as used');
reset role;

-- Expired link
update public.organization_invitations set expires_at = now() - interval '1 minute'
  where id = (select id from tokens where name = 'acct');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
set local role authenticated;
select throws_ok(
  $$ select public.accept_invitation((select token from tokens where name = 'acct')) $$,
  'P0002', null, 'an expired link cannot be used');
reset role;

-- Revoked link
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a9');
set local role authenticated;
select throws_ok(
  $$ select public.revoke_invitation((select id from tokens where name = 'admin')) $$,
  'P0002', null, 'admin cannot revoke an admin invitation (outside their rights)');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok($$ select public.revoke_invitation((select id from tokens where name = 'admin')) $$,
  'owner revokes the admin invitation');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
set local role authenticated;
select throws_ok(
  $$ select public.accept_invitation((select token from tokens where name = 'admin')) $$,
  'P0002', null, 'a revoked link cannot be used');
reset role;

-- ---------------------------------------------------------------------------
-- Roster
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select results_eq(
  $$ select full_name, role, is_me from public.list_members((select org from ctx)) where role in ('owner','operator') $$,
  $$ values ('Owner A'::text, 'owner'::text, true), ('Operator One'::text, 'operator'::text, false) $$,
  'owner sees the roster with names, owners first');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select results_eq(
  $$ select role from public.list_members((select org from ctx)) $$,
  array['operator'], 'an operator sees only themselves in the roster');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select is_empty($$ select * from public.list_members((select org from ctx)) $$,
  'another tenant sees no roster');
reset role;

-- ---------------------------------------------------------------------------
-- Role changes, suspension, removal
-- ---------------------------------------------------------------------------
create temp table mem as select m.user_id, m.id from public.organization_members m, ctx where m.organization_id = ctx.org;
grant select on mem to authenticated;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a9');
set local role authenticated;
select lives_ok(
  $$ select public.change_member_role((select id from mem where user_id = '00000000-0000-4000-8000-0000000000b1'), 'fleet_manager') $$,
  'admin promotes an operator to fleet manager');
select throws_ok(
  $$ select public.change_member_role((select id from mem where user_id = '00000000-0000-4000-8000-0000000000b1'), 'admin') $$,
  '42501', null, 'admin cannot promote anyone to admin');
select throws_ok(
  $$ select public.change_member_role((select id from mem where user_id = '00000000-0000-4000-8000-0000000000a1'), 'operator') $$,
  '42501', null, 'admin cannot demote the owner');
select throws_ok(
  $$ select public.change_member_role((select id from mem where user_id = '00000000-0000-4000-8000-0000000000a9'), 'owner') $$,
  '42501', 'You cannot change your own membership', 'nobody can change their own role');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
set local role authenticated;
select throws_ok(
  $$ select public.remove_member((select id from mem where user_id = '00000000-0000-4000-8000-0000000000b1')) $$,
  'P0002', null, 'another tenant cannot remove (or even find) a member');
reset role;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok(
  $$ select public.set_member_status((select id from mem where user_id = '00000000-0000-4000-8000-0000000000b1'), 'suspended') $$,
  'owner suspends a member');
select results_eq(
  $$ select full_name, status from public.list_members((select org from ctx)) where full_name = 'Operator One' $$,
  $$ values ('Operator One'::text, 'suspended'::text) $$,
  'the owner still sees a suspended member''s name (migration 0005)');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
set local role authenticated;
select is_empty($$ select * from public.my_memberships() $$, 'a suspended member loses access at once');
select results_eq($$ select full_name from public.profiles $$, array['Operator One'],
  'a suspended member still sees only their own profile');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select lives_ok(
  $$ select public.set_member_status((select id from mem where user_id = '00000000-0000-4000-8000-0000000000b1'), 'active') $$,
  'owner reactivates the member');
select lives_ok(
  $$ select public.remove_member((select id from mem where user_id = '00000000-0000-4000-8000-0000000000b1')) $$,
  'owner removes the member');
reset role;

select is(
  (select array_agg(action order by action) from public.audit_logs, ctx where organization_id = ctx.org
     and action like 'member.%'),
  array['member.joined', 'member.reactivated', 'member.removed', 'member.role_changed', 'member.suspended'],
  'every membership change is in the audit log');
select is_empty(
  $$ select id from public.audit_logs where metadata::text ~* '(ramesh|\+91|@)' $$,
  'audit metadata never contains labels, phones or emails');

-- Owner-to-owner: a second owner can demote the first, but never the last.
insert into public.organization_members (organization_id, user_id, role)
  select org, '00000000-0000-4000-8000-0000000000d1', 'owner' from ctx;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000d1');
set local role authenticated;
select lives_ok(
  $$ select public.change_member_role((select m.id from public.organization_members m, ctx where m.organization_id = ctx.org and m.user_id = '00000000-0000-4000-8000-0000000000a1'), 'admin') $$,
  'a co-owner can demote another owner');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
select throws_ok(
  $$ select public.change_member_role((select m.id from public.organization_members m, ctx where m.organization_id = ctx.org and m.user_id = '00000000-0000-4000-8000-0000000000d1'), 'admin') $$,
  '42501', null, 'the demoted admin cannot demote the remaining owner');
reset role;

select * from finish();
rollback;
