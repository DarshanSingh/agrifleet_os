-- =============================================================================
-- AgriFleet OS — Migration 0006: machines, categories and billing units
--
-- Categories and billing units are per-organization rows, not enums, so each
-- business can add its own (e.g. "Super seeder", "per killa"). Every org gets
-- system defaults on creation; system rows carry a code the UI translates,
-- custom rows carry a name.
--
-- Machines reference a category and (optionally) a default billing unit and
-- default rate in paise. Composite foreign keys guarantee the category and
-- unit belong to the SAME organization as the machine.
--
-- Access: every member can view (machines:view); owner/admin/fleet manager
-- can add and edit (machines:manage). Nothing is deleted; machines are
-- retired and categories/units deactivated. Every machine change is audited.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Categories
-- -----------------------------------------------------------------------------
create table public.machine_categories (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  -- Set for built-in categories; must match MACHINE_CATEGORY_CODES in packages/domain.
  code            text check (code in ('baler', 'rake', 'tractor', 'combine', 'rotavator', 'jcb', 'other')),
  -- Required for custom categories; ignored for built-in ones.
  name            text check (name is null or char_length(btrim(name)) between 2 and 40),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint machine_categories_code_or_name check (code is not null or name is not null),
  constraint machine_categories_id_org_key unique (id, organization_id)
);

create unique index machine_categories_org_code_idx
  on public.machine_categories (organization_id, code) where code is not null;
create unique index machine_categories_org_name_idx
  on public.machine_categories (organization_id, lower(btrim(name))) where name is not null;

create trigger machine_categories_set_updated_at
  before update on public.machine_categories
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Billing units
-- -----------------------------------------------------------------------------
create table public.billing_units (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  -- Must match BILLING_UNIT_CODES in packages/domain.
  code            text check (code in ('acre', 'hour', 'bale', 'trip', 'day', 'tonne')),
  name            text check (name is null or char_length(btrim(name)) between 1 and 30),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint billing_units_code_or_name check (code is not null or name is not null),
  constraint billing_units_id_org_key unique (id, organization_id)
);

create unique index billing_units_org_code_idx
  on public.billing_units (organization_id, code) where code is not null;
create unique index billing_units_org_name_idx
  on public.billing_units (organization_id, lower(btrim(name))) where name is not null;

create trigger billing_units_set_updated_at
  before update on public.billing_units
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Machines
-- -----------------------------------------------------------------------------
create table public.machines (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete restrict,
  category_id        uuid not null,
  name               text not null check (char_length(btrim(name)) between 2 and 80),
  registration_no    text check (registration_no is null or registration_no ~ '^[A-Z0-9]{4,12}$'),
  make_model         text check (make_model is null or char_length(make_model) <= 60),
  year_of_purchase   integer check (year_of_purchase is null or year_of_purchase between 1950 and 2100),
  status             text not null default 'active' check (status in ('active', 'in_repair', 'retired')),
  default_unit_id    uuid,
  default_rate_paise bigint check (default_rate_paise is null or default_rate_paise between 0 and 100000000),
  notes              text check (notes is null or char_length(notes) <= 500),
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint machines_category_same_org
    foreign key (category_id, organization_id)
    references public.machine_categories (id, organization_id) on delete restrict,
  constraint machines_unit_same_org
    foreign key (default_unit_id, organization_id)
    references public.billing_units (id, organization_id) on delete restrict,
  constraint machines_rate_needs_unit check (default_rate_paise is null or default_unit_id is not null)
);

comment on column public.machines.default_rate_paise is 'Default charge per default unit, in paise (₹1 = 100).';
comment on column public.machines.registration_no is 'Vehicle registration, uppercase letters and digits only, e.g. HR56A1234.';

create index machines_org_status_idx on public.machines (organization_id, status);
create index machines_category_idx on public.machines (category_id);
create index machines_default_unit_idx on public.machines (default_unit_id);
create index machines_created_by_idx on public.machines (created_by);
create unique index machines_org_name_idx on public.machines (organization_id, lower(btrim(name)));
create unique index machines_org_registration_idx
  on public.machines (organization_id, registration_no) where registration_no is not null;

create trigger machines_set_updated_at
  before update on public.machines
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Seed defaults for every organization (new and existing)
-- -----------------------------------------------------------------------------
create function private.seed_org_catalog(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.machine_categories (organization_id, code)
  select p_org, c from unnest(array['baler', 'rake', 'tractor', 'combine', 'rotavator', 'jcb', 'other']) c
  on conflict do nothing;
  insert into public.billing_units (organization_id, code)
  select p_org, u from unnest(array['acre', 'hour', 'bale', 'trip', 'day', 'tonne']) u
  on conflict do nothing;
$$;

create function private.seed_org_catalog_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_org_catalog(new.id);
  return new;
end;
$$;

revoke execute on function private.seed_org_catalog(uuid) from public;
revoke execute on function private.seed_org_catalog_trigger() from public;

create trigger organizations_seed_catalog
  after insert on public.organizations
  for each row execute function private.seed_org_catalog_trigger();

select private.seed_org_catalog(id) from public.organizations;

-- -----------------------------------------------------------------------------
-- Audit machine changes (no free text in metadata)
-- -----------------------------------------------------------------------------
create function private.audit_machine_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.organization_id, 'machine.created', 'machine', new.id,
                                jsonb_build_object('status', new.status));
  elsif new.status is distinct from old.status then
    perform private.write_audit(new.organization_id, 'machine.status_changed', 'machine', new.id,
                                jsonb_build_object('from', old.status, 'to', new.status));
  elsif new.default_rate_paise is distinct from old.default_rate_paise
        or new.default_unit_id is distinct from old.default_unit_id then
    perform private.write_audit(new.organization_id, 'machine.rate_changed', 'machine', new.id,
                                jsonb_build_object('from_paise', old.default_rate_paise,
                                                   'to_paise', new.default_rate_paise));
  else
    perform private.write_audit(new.organization_id, 'machine.updated', 'machine', new.id, '{}'::jsonb);
  end if;
  return new;
end;
$$;

revoke execute on function private.audit_machine_change() from public;

create trigger machines_audit
  after insert or update on public.machines
  for each row execute function private.audit_machine_change();

-- -----------------------------------------------------------------------------
-- Privileges: insert/update only the business columns; never organization_id
-- on update, never delete.
-- -----------------------------------------------------------------------------
revoke all on public.machine_categories, public.billing_units, public.machines from anon, authenticated;

grant select on public.machine_categories, public.billing_units, public.machines to authenticated;

grant insert (organization_id, name) on public.machine_categories to authenticated;
grant update (name, active) on public.machine_categories to authenticated;
grant insert (organization_id, name) on public.billing_units to authenticated;
grant update (name, active) on public.billing_units to authenticated;

grant insert (id, organization_id, category_id, name, registration_no, make_model, year_of_purchase,
              status, default_unit_id, default_rate_paise, notes)
  on public.machines to authenticated;
grant update (category_id, name, registration_no, make_model, year_of_purchase, status,
              default_unit_id, default_rate_paise, notes)
  on public.machines to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.machine_categories enable row level security;
alter table public.billing_units enable row level security;
alter table public.machines enable row level security;

create policy machine_categories_select on public.machine_categories
  for select to authenticated using (private.is_member(organization_id));
create policy machine_categories_insert on public.machine_categories
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));
create policy machine_categories_update on public.machine_categories
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));

create policy billing_units_select on public.billing_units
  for select to authenticated using (private.is_member(organization_id));
create policy billing_units_insert on public.billing_units
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));
create policy billing_units_update on public.billing_units
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));

create policy machines_select on public.machines
  for select to authenticated using (private.is_member(organization_id));
create policy machines_insert on public.machines
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));
create policy machines_update on public.machines
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));
