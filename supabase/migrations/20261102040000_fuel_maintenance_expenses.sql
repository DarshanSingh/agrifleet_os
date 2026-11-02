-- =============================================================================
-- AgriFleet OS — Migration 0008: diesel, maintenance and expenses
--
-- The cost side of profit:
--   fuel_logs            diesel put into a machine (litres, ₹, meter reading)
--   maintenance_records  breakdowns, services and repairs (with cost once fixed)
--   expense_categories   per-org expense heads (built-in codes + custom names)
--   expenses             everything else: labour, spare parts, tyres, EMI, ...
--
-- Nothing is deleted. A wrong entry is "voided" (voided_at set) by someone
-- allowed to manage it; voided rows stay visible but are left out of totals,
-- and can't be changed afterwards.
--
-- Access:
--   fuel:      owner/admin/fleet manager/accountant read all; operators read
--              their own; owner/admin/fleet manager write; operators add
--              their own fill-ups only.
--   repairs:   owner/admin/fleet manager read and write; operators report a
--              breakdown for any machine and read their own reports.
--              Reporting a breakdown puts the machine "in repair"; fixing the
--              last open breakdown/repair puts it back to "working".
--   expenses:  owner/admin/accountant (finance roles) only.
-- Clients may supply ids (UUIDs) so offline entries sync idempotently.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Diesel
-- -----------------------------------------------------------------------------
create table public.fuel_logs (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete restrict,
  machine_id        uuid not null,
  operator_id       uuid,
  filled_on         date not null default ((now() at time zone 'Asia/Kolkata')::date),
  litres            numeric(10, 2) not null check (litres > 0 and litres <= 5000),
  amount_paise      bigint check (amount_paise is null or amount_paise between 0 and 10000000),
  -- Hour meter or odometer reading, whichever the machine has.
  meter_reading     numeric(10, 1) check (meter_reading is null or meter_reading between 0 and 10000000),
  station           text check (station is null or char_length(station) <= 60),
  notes             text check (notes is null or char_length(notes) <= 500),
  client_created_at timestamptz,
  voided_at         timestamptz,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint fuel_logs_machine_same_org
    foreign key (machine_id, organization_id)
    references public.machines (id, organization_id) on delete restrict,
  constraint fuel_logs_operator_same_org
    foreign key (organization_id, operator_id)
    references public.organization_members (organization_id, user_id) on delete set null (operator_id)
);

create index fuel_logs_org_date_idx on public.fuel_logs (organization_id, filled_on desc);
create index fuel_logs_machine_idx on public.fuel_logs (machine_id, filled_on desc);
create index fuel_logs_operator_idx on public.fuel_logs (operator_id);
create index fuel_logs_created_by_idx on public.fuel_logs (created_by);

create trigger fuel_logs_set_updated_at
  before update on public.fuel_logs
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Maintenance
-- -----------------------------------------------------------------------------
create table public.maintenance_records (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete restrict,
  machine_id        uuid not null,
  kind              text not null default 'breakdown' check (kind in ('breakdown', 'service', 'repair')),
  status            text not null default 'open' check (status in ('open', 'fixed')),
  reported_on       date not null default ((now() at time zone 'Asia/Kolkata')::date),
  fixed_on          date,
  description       text not null check (char_length(btrim(description)) between 2 and 500),
  cost_paise        bigint check (cost_paise is null or cost_paise between 0 and 100000000),
  -- Workshop or mechanic (mistri).
  vendor            text check (vendor is null or char_length(vendor) <= 80),
  client_created_at timestamptz,
  voided_at         timestamptz,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint maintenance_machine_same_org
    foreign key (machine_id, organization_id)
    references public.machines (id, organization_id) on delete restrict,
  constraint maintenance_fixed_has_date check (status <> 'fixed' or fixed_on is not null),
  constraint maintenance_fixed_after_reported check (fixed_on is null or fixed_on >= reported_on)
);

create index maintenance_org_status_idx on public.maintenance_records (organization_id, status, reported_on desc);
create index maintenance_machine_idx on public.maintenance_records (machine_id, reported_on desc);
create index maintenance_created_by_idx on public.maintenance_records (created_by);

create trigger maintenance_set_updated_at
  before update on public.maintenance_records
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Expense categories (same pattern as machine categories)
-- -----------------------------------------------------------------------------
create table public.expense_categories (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  code            text check (code in ('labour', 'spare_parts', 'tyres', 'insurance', 'permit_tax',
                                       'transport', 'food', 'rent', 'loan_emi', 'other')),
  name            text check (name is null or char_length(btrim(name)) between 1 and 30),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint expense_categories_code_or_name check (code is not null or name is not null),
  constraint expense_categories_id_org_key unique (id, organization_id)
);

create unique index expense_categories_org_code_idx
  on public.expense_categories (organization_id, code) where code is not null;
create unique index expense_categories_org_name_idx
  on public.expense_categories (organization_id, lower(btrim(name))) where name is not null;

create trigger expense_categories_set_updated_at
  before update on public.expense_categories
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Expenses
-- -----------------------------------------------------------------------------
create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  category_id     uuid not null,
  -- Optional: the machine this cost belongs to (for per-machine profit).
  machine_id      uuid,
  spent_on        date not null default ((now() at time zone 'Asia/Kolkata')::date),
  amount_paise    bigint not null check (amount_paise between 1 and 1000000000),
  paid_to         text check (paid_to is null or char_length(paid_to) <= 80),
  payment_mode    text check (payment_mode is null or payment_mode in ('cash', 'upi', 'bank', 'credit')),
  notes           text check (notes is null or char_length(notes) <= 500),
  voided_at       timestamptz,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint expenses_category_same_org
    foreign key (category_id, organization_id)
    references public.expense_categories (id, organization_id) on delete restrict,
  constraint expenses_machine_same_org
    foreign key (machine_id, organization_id)
    references public.machines (id, organization_id) on delete restrict
);

create index expenses_org_date_idx on public.expenses (organization_id, spent_on desc);
create index expenses_category_idx on public.expenses (category_id);
create index expenses_machine_idx on public.expenses (machine_id);
create index expenses_created_by_idx on public.expenses (created_by);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Seed expense categories for every organization (new and existing)
-- -----------------------------------------------------------------------------
create function private.seed_expense_categories(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.expense_categories (organization_id, code)
  select p_org, c from unnest(array['labour', 'spare_parts', 'tyres', 'insurance', 'permit_tax',
                                    'transport', 'food', 'rent', 'loan_emi', 'other']) c
  on conflict do nothing;
$$;

create function private.seed_expense_categories_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_expense_categories(new.id);
  return new;
end;
$$;

revoke execute on function private.seed_expense_categories(uuid) from public;
revoke execute on function private.seed_expense_categories_trigger() from public;

create trigger organizations_seed_expense_categories
  after insert on public.organizations
  for each row execute function private.seed_expense_categories_trigger();

select private.seed_expense_categories(id) from public.organizations;

-- -----------------------------------------------------------------------------
-- Guards
-- -----------------------------------------------------------------------------
create function private.is_manager_of(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Direct SQL (migrations, service role) has no auth.uid() and is trusted.
  select (select auth.uid()) is null
      or private.has_role(org, array['owner', 'admin', 'fleet_manager']);
$$;

revoke execute on function private.is_manager_of(uuid) from public;
grant execute on function private.is_manager_of(uuid) to authenticated;

-- Voided rows are frozen; voiding is one-way.
create function private.guard_voided()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.voided_at is not null then
    raise exception 'voided entries cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function private.guard_voided() from public;

create trigger fuel_logs_guard_voided before update on public.fuel_logs
  for each row execute function private.guard_voided();
create trigger maintenance_guard_voided before update on public.maintenance_records
  for each row execute function private.guard_voided();
create trigger expenses_guard_voided before update on public.expenses
  for each row execute function private.guard_voided();

-- Operators may only report a new breakdown: no cost, not fixed.
create function private.prepare_maintenance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_manager_of(new.organization_id) then
    if tg_op <> 'INSERT' or new.kind <> 'breakdown' or new.status <> 'open'
       or new.cost_paise is not null or new.fixed_on is not null then
      raise exception 'operators can only report a breakdown' using errcode = '42501';
    end if;
  end if;
  if new.status = 'fixed' and new.fixed_on is null then
    new.fixed_on := (now() at time zone 'Asia/Kolkata')::date;
  end if;
  if new.status = 'open' then
    new.fixed_on := null;
  end if;
  return new;
end;
$$;

revoke execute on function private.prepare_maintenance() from public;

create trigger maintenance_prepare
  before insert or update on public.maintenance_records
  for each row execute function private.prepare_maintenance();

-- Keep the machine's status in step with open breakdowns/repairs.
create function private.sync_machine_repair_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_count int;
begin
  if new.kind = 'service' then
    return new;
  end if;
  select count(*) into open_count
  from public.maintenance_records
  where machine_id = new.machine_id and organization_id = new.organization_id
    and status = 'open' and voided_at is null and kind in ('breakdown', 'repair');

  if open_count > 0 then
    update public.machines set status = 'in_repair'
    where id = new.machine_id and organization_id = new.organization_id and status = 'active';
  else
    update public.machines set status = 'active'
    where id = new.machine_id and organization_id = new.organization_id and status = 'in_repair';
  end if;
  return new;
end;
$$;

revoke execute on function private.sync_machine_repair_status() from public;

create trigger maintenance_sync_machine
  after insert or update of status, voided_at on public.maintenance_records
  for each row execute function private.sync_machine_repair_status();

-- -----------------------------------------------------------------------------
-- Audit (amounts and ids only; no free text)
-- -----------------------------------------------------------------------------
create function private.audit_cost_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entity text := tg_argv[0];
  amount bigint;
begin
  -- to_jsonb avoids referencing a column the table doesn't have.
  amount := coalesce(to_jsonb(new) ->> 'amount_paise', to_jsonb(new) ->> 'cost_paise')::bigint;
  if tg_op = 'INSERT' then
    perform private.write_audit(new.organization_id, entity || '.created', entity, new.id,
      jsonb_build_object('amount_paise', amount));
  elsif new.voided_at is not null and old.voided_at is null then
    perform private.write_audit(new.organization_id, entity || '.voided', entity, new.id,
      jsonb_build_object('amount_paise', amount));
  else
    perform private.write_audit(new.organization_id, entity || '.updated', entity, new.id,
      jsonb_build_object('amount_paise', amount));
  end if;
  return new;
end;
$$;

revoke execute on function private.audit_cost_entry() from public;

create trigger fuel_logs_audit after insert or update on public.fuel_logs
  for each row execute function private.audit_cost_entry('fuel_log');
create trigger maintenance_audit after insert or update on public.maintenance_records
  for each row execute function private.audit_cost_entry('maintenance');
create trigger expenses_audit after insert or update on public.expenses
  for each row execute function private.audit_cost_entry('expense');

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on public.fuel_logs, public.maintenance_records, public.expense_categories, public.expenses
  from anon, authenticated;

grant select on public.fuel_logs, public.maintenance_records, public.expense_categories, public.expenses
  to authenticated;

grant insert (id, organization_id, machine_id, operator_id, filled_on, litres, amount_paise,
              meter_reading, station, notes, client_created_at)
  on public.fuel_logs to authenticated;
grant update (voided_at) on public.fuel_logs to authenticated;

grant insert (id, organization_id, machine_id, kind, status, reported_on, fixed_on, description,
              cost_paise, vendor, client_created_at)
  on public.maintenance_records to authenticated;
grant update (kind, status, reported_on, fixed_on, description, cost_paise, vendor, voided_at)
  on public.maintenance_records to authenticated;

grant insert (organization_id, name) on public.expense_categories to authenticated;
grant update (name, active) on public.expense_categories to authenticated;

grant insert (id, organization_id, category_id, machine_id, spent_on, amount_paise, paid_to,
              payment_mode, notes)
  on public.expenses to authenticated;
grant update (voided_at) on public.expenses to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.fuel_logs enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;

create policy fuel_logs_select on public.fuel_logs
  for select to authenticated
  using (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager', 'accountant'])
    or (private.has_role(organization_id, array['operator'])
        and (operator_id = (select auth.uid()) or created_by = (select auth.uid())))
  );
create policy fuel_logs_insert on public.fuel_logs
  for insert to authenticated
  with check (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager'])
    or (private.has_role(organization_id, array['operator']) and operator_id = (select auth.uid()))
  );
create policy fuel_logs_update on public.fuel_logs
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));

create policy maintenance_select on public.maintenance_records
  for select to authenticated
  using (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager'])
    or (private.has_role(organization_id, array['operator']) and created_by = (select auth.uid()))
  );
create policy maintenance_insert on public.maintenance_records
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager', 'operator']));
create policy maintenance_update on public.maintenance_records
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));

create policy expense_categories_select on public.expense_categories
  for select to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
create policy expense_categories_insert on public.expense_categories
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
create policy expense_categories_update on public.expense_categories
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'accountant']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'accountant']));

create policy expenses_select on public.expenses
  for select to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
create policy expenses_update on public.expenses
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'accountant']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
