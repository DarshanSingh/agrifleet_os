-- =============================================================================
-- AgriFleet OS — Migration 0001: core tenancy
--
-- Creates: private helper schema, profiles, organizations, organization_members,
--          platform_admins, audit_logs, updated_at trigger, RLS policies.
--
-- Security model (see docs/ARCHITECTURE.md):
--   * Membership in organization_members is the ONLY source of tenant access.
--   * RLS is enabled on every table; policies call private.* helpers.
--   * Clients never insert organizations or memberships directly. That happens
--     through SECURITY DEFINER RPCs (migration 0002) which also write audit_logs.
--   * audit_logs is append-only, enforced by grants AND a trigger.
--   * Platform super admins live in platform_admins, never as an org role.
--
-- Never edit this file after it has been applied anywhere. Add a new migration.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Private schema for helpers (not exposed through the Data API)
-- -----------------------------------------------------------------------------
create schema if not exists private;

revoke all on schema private from public;
revoke all on schema private from anon;
-- RLS policies run as the querying role, so `authenticated` needs USAGE to call
-- the helper functions. The schema is not in the API's exposed schemas, so these
-- functions cannot be called as RPC endpoints.
grant usage on schema private to authenticated;

-- Functions are executable by PUBLIC by default; switch that off for this
-- schema and grant explicitly per function.
alter default privileges in schema private revoke execute on functions from public;

-- -----------------------------------------------------------------------------
-- 2. Shared trigger: updated_at
-- -----------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. profiles — one row per auth user
-- -----------------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text not null default ''
                     check (char_length(full_name) <= 120),
  phone            text
                     check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  preferred_locale text not null default 'en'
                     check (preferred_locale in ('en', 'hi')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.profiles is
  'Per-user profile. Created automatically on sign-up. Phone is stored in E.164 (+91...).';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. organizations — the tenant
-- -----------------------------------------------------------------------------
create table public.organizations (
  id             uuid primary key default gen_random_uuid(),
  name           text not null
                   check (char_length(btrim(name)) between 2 and 120),
  slug           text not null unique
                   check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  state_code     text
                   check (state_code is null or state_code ~ '^[A-Z]{2}$'),
  district       text
                   check (district is null or char_length(district) <= 80),
  default_locale text not null default 'hi'
                   check (default_locale in ('en', 'hi')),
  timezone       text not null default 'Asia/Kolkata'
                   check (timezone = 'Asia/Kolkata'),
  currency       text not null default 'INR'
                   check (currency = 'INR'),
  status         text not null default 'active'
                   check (status in ('active', 'suspended')),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.organizations is
  'Tenant. Created only via public.create_organization() (migration 0002). Never hard-deleted.';
comment on column public.organizations.state_code is
  'Indian state/UT code, e.g. HR (Haryana), PB (Punjab).';

create index organizations_created_by_idx on public.organizations (created_by);

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. organization_members — the access-control source of truth
-- -----------------------------------------------------------------------------
create table public.organization_members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  user_id         uuid not null references auth.users (id) on delete cascade,
  -- Must match ORG_ROLES in packages/domain/src/roles.ts.
  role            text not null
                    check (role in ('owner', 'admin', 'fleet_manager', 'accountant', 'operator')),
  status          text not null default 'active'
                    check (status in ('active', 'suspended')),
  invited_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint organization_members_org_user_key unique (organization_id, user_id)
);

comment on table public.organization_members is
  'Who belongs to which organization, with which role. Written only by SECURITY DEFINER functions.';

-- (organization_id, user_id) is covered by the unique constraint's index.
create index organization_members_user_id_idx on public.organization_members (user_id);
create index organization_members_invited_by_idx on public.organization_members (invited_by);

create trigger organization_members_set_updated_at
  before update on public.organization_members
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. platform_admins — SaaS super admins (NOT an organization role)
-- -----------------------------------------------------------------------------
create table public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.platform_admins is
  'SaaS super admins. Managed only by SQL run by the project owner. Grants no tenant data access by itself.';

-- -----------------------------------------------------------------------------
-- 7. audit_logs — append-only
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id              uuid primary key default gen_random_uuid(),
  -- NULL for platform-level events (e.g. super admin actions).
  organization_id uuid references public.organizations (id) on delete restrict,
  actor_user_id   uuid references auth.users (id) on delete set null,
  action          text not null
                    check (action ~ '^[a-z_]+\.[a-z_]+$'),
  entity_type     text not null
                    check (entity_type ~ '^[a-z_]+$'),
  entity_id       uuid,
  -- Never put customer PII (phone, Aadhaar, bank details) in metadata.
  metadata        jsonb not null default '{}'::jsonb
                    check (jsonb_typeof(metadata) = 'object'),
  created_at      timestamptz not null default now()
);

comment on table public.audit_logs is
  'Append-only audit trail. Insert only via private.write_audit(). Metadata must not contain PII.';

create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

create function private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only'
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_logs_no_update
  before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_mutation();

create trigger audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function private.prevent_audit_mutation();

-- -----------------------------------------------------------------------------
-- 8. Helper functions used by RLS
--    SECURITY DEFINER so they can read organization_members without recursing
--    into its own RLS policies. search_path is empty; every name is qualified.
--    `(select auth.uid())` lets Postgres evaluate the uid once per statement.
-- -----------------------------------------------------------------------------
create function private.is_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create function private.has_role(org uuid, roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any (roles)
  );
$$;

-- True when the caller manages people (owner/admin/fleet_manager) in an
-- organization where `target` is also an active member.
create function private.can_view_profile_of(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members them
      on them.organization_id = me.organization_id
    where me.user_id = (select auth.uid())
      and me.status = 'active'
      and me.role in ('owner', 'admin', 'fleet_manager')
      and them.user_id = target
      and them.status = 'active'
  );
$$;

create function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins pa where pa.user_id = (select auth.uid())
  );
$$;

-- The single write path into audit_logs. Called by other SECURITY DEFINER
-- functions; not executable by clients.
create function private.write_audit(
  p_organization_id uuid,
  p_action          text,
  p_entity_type     text,
  p_entity_id       uuid,
  p_metadata        jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (p_organization_id, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function private.set_updated_at()           from public;
revoke execute on function private.prevent_audit_mutation()   from public;
revoke execute on function private.is_member(uuid)            from public;
revoke execute on function private.has_role(uuid, text[])     from public;
revoke execute on function private.can_view_profile_of(uuid)  from public;
revoke execute on function private.is_platform_admin()        from public;
revoke execute on function private.write_audit(uuid, text, text, uuid, jsonb) from public;

grant execute on function private.is_member(uuid)            to authenticated;
grant execute on function private.has_role(uuid, text[])     to authenticated;
grant execute on function private.can_view_profile_of(uuid)  to authenticated;
grant execute on function private.is_platform_admin()        to authenticated;
-- write_audit: no client grant. Only definer functions (owned by postgres) call it.

-- -----------------------------------------------------------------------------
-- 9. Last-owner protection
--    An organization must always keep at least one active owner. Blocks
--    demoting, suspending or removing the last one, including via user deletion.
-- -----------------------------------------------------------------------------
create function private.ensure_owner_remains()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active')
  then
    if not exists (
      select 1 from public.organization_members m
      where m.organization_id = old.organization_id
        and m.id <> old.id
        and m.role = 'owner'
        and m.status = 'active'
    ) then
      raise exception 'organization % must keep at least one active owner', old.organization_id
        using errcode = 'check_violation';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

revoke execute on function private.ensure_owner_remains() from public;

create trigger organization_members_keep_owner
  before update of role, status or delete on public.organization_members
  for each row execute function private.ensure_owner_remains();

-- Moving a membership to another org or user would bypass every check above.
create function private.prevent_membership_rekey()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id <> old.organization_id or new.user_id <> old.user_id then
    raise exception 'organization_id and user_id of a membership cannot change'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function private.prevent_membership_rekey() from public;

create trigger organization_members_no_rekey
  before update of organization_id, user_id on public.organization_members
  for each row execute function private.prevent_membership_rekey();

-- -----------------------------------------------------------------------------
-- 10. Auto-create a profile for every new auth user
-- -----------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name   text := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
  v_locale text := coalesce(new.raw_user_meta_data ->> 'preferred_locale', 'en');
begin
  if v_locale not in ('en', 'hi') then
    v_locale := 'en';
  end if;

  insert into public.profiles (id, full_name, preferred_locale)
  values (new.id, v_name, v_locale)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- 11. Table privileges (defense in depth on top of RLS)
--     Supabase grants ALL on new public tables to anon/authenticated by default.
--     Reset that, then grant the minimum.
-- -----------------------------------------------------------------------------
revoke all on public.profiles, public.organizations, public.organization_members,
              public.platform_admins, public.audit_logs
  from anon, authenticated;

grant select on public.profiles, public.organizations, public.organization_members,
               public.platform_admins, public.audit_logs
  to authenticated;

-- Column-level UPDATE: clients may only change these fields. Everything else
-- (slug, status, role, ids, timestamps) changes only through definer functions.
grant update (full_name, phone, preferred_locale) on public.profiles to authenticated;
grant update (name, state_code, district, default_locale) on public.organizations to authenticated;

-- -----------------------------------------------------------------------------
-- 12. Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.organizations        enable row level security;
alter table public.organization_members enable row level security;
alter table public.platform_admins      enable row level security;
alter table public.audit_logs           enable row level security;

-- profiles: see yourself; managers see members of orgs they manage.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.can_view_profile_of(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- organizations: members read; owner/admin edit the allowed columns.
create policy organizations_select on public.organizations
  for select to authenticated
  using (private.is_member(id));

create policy organizations_update on public.organizations
  for update to authenticated
  using (private.has_role(id, array['owner', 'admin']))
  with check (private.has_role(id, array['owner', 'admin']));

-- organization_members: everyone sees their own memberships; managers see the
-- whole roster of their organization. No client write policies.
create policy organization_members_select on public.organization_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_role(organization_id, array['owner', 'admin', 'fleet_manager'])
  );

-- platform_admins: a user can only learn whether they themselves are one.
create policy platform_admins_select_self on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- audit_logs: owner/admin read their organization's trail. No write policies.
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (
    organization_id is not null
    and private.has_role(organization_id, array['owner', 'admin'])
  );
