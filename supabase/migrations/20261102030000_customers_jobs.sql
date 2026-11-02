-- =============================================================================
-- AgriFleet OS — Migration 0007: customers and jobs
--
-- Customers: farmers and other clients of a business. Visible to owner, admin,
-- fleet manager and accountant (phone numbers are personal data, operators
-- don't get the customer list).
--
-- Jobs: one piece of work by one machine — booked, in progress, done or
-- cancelled. Quantity is in the job's billing unit (acre, hour, bale, ...),
-- rate is in paise per unit, and the amount is computed by the database, so
-- no client can send an amount that doesn't match quantity x rate.
--
-- Jobs carry a snapshot of the farmer's name, phone and village. Managers can
-- link a job to a customer (the snapshot is then copied from the customer);
-- operators in the field just type the farmer's details. That lets operators
-- log work offline without seeing the whole customer list.
--
-- Offline: clients may generate the job id (UUID). Re-sending the same insert
-- fails with a primary-key conflict, which the client treats as "already
-- synced", so retries never create duplicates.
--
-- Access (RLS + guard trigger):
--   owner/admin/fleet manager: everything in their business;
--   accountant: read all jobs;
--   operator: read jobs assigned to or created by them; log their own work;
--             move their own open jobs forward (start / done) and record the
--             quantity. They can't set prices, cancel, reassign, or change a
--             finished job.
-- Nothing is deleted. Jobs are cancelled; customers are deactivated.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Customers
-- -----------------------------------------------------------------------------
create table public.customers (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  name            text not null check (char_length(btrim(name)) between 2 and 80),
  -- E.164 Indian mobile, e.g. +919812345678 (normalised by packages/validation).
  phone           text check (phone is null or phone ~ '^\+91[6-9][0-9]{9}$'),
  village         text check (village is null or char_length(village) <= 60),
  notes           text check (notes is null or char_length(notes) <= 500),
  active          boolean not null default true,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint customers_id_org_key unique (id, organization_id)
);

create index customers_org_name_idx on public.customers (organization_id, lower(name));
create index customers_created_by_idx on public.customers (created_by);
create unique index customers_org_phone_idx
  on public.customers (organization_id, phone) where phone is not null;

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Jobs
-- -----------------------------------------------------------------------------
-- machines needs (id, organization_id) unique for the composite FK below.
alter table public.machines add constraint machines_id_org_key unique (id, organization_id);

create table public.jobs (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete restrict,
  customer_id       uuid,
  farmer_name       text check (farmer_name is null or char_length(btrim(farmer_name)) between 2 and 80),
  farmer_phone      text check (farmer_phone is null or farmer_phone ~ '^\+91[6-9][0-9]{9}$'),
  village           text check (village is null or char_length(village) <= 60),
  machine_id        uuid not null,
  operator_id       uuid,
  unit_id           uuid not null,
  quantity          numeric(12, 3) check (quantity is null or quantity between 0 and 1000000),
  rate_paise        bigint check (rate_paise is null or rate_paise between 0 and 100000000),
  amount_paise      bigint generated always as (round(quantity * rate_paise)::bigint) stored,
  bale_count        integer check (bale_count is null or bale_count between 0 and 1000000),
  status            text not null default 'booked'
                      check (status in ('booked', 'in_progress', 'done', 'cancelled')),
  work_date         date not null default ((now() at time zone 'Asia/Kolkata')::date),
  started_at        timestamptz,
  completed_at      timestamptz,
  notes             text check (notes is null or char_length(notes) <= 500),
  -- When the entry was made on the phone (may be earlier than created_at if offline).
  client_created_at timestamptz,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint jobs_customer_same_org
    foreign key (customer_id, organization_id)
    references public.customers (id, organization_id) on delete restrict,
  constraint jobs_machine_same_org
    foreign key (machine_id, organization_id)
    references public.machines (id, organization_id) on delete restrict,
  constraint jobs_unit_same_org
    foreign key (unit_id, organization_id)
    references public.billing_units (id, organization_id) on delete restrict,
  -- Removing a member keeps their jobs; the job just loses its operator.
  constraint jobs_operator_same_org
    foreign key (organization_id, operator_id)
    references public.organization_members (organization_id, user_id) on delete set null (operator_id),
  constraint jobs_has_farmer check (customer_id is not null or farmer_name is not null),
  constraint jobs_done_has_quantity check (status <> 'done' or quantity is not null)
);

comment on column public.jobs.amount_paise is 'Computed: round(quantity x rate_paise). Never written by clients.';
comment on column public.jobs.farmer_name is 'Snapshot shown on the job; copied from the customer when linked.';

create index jobs_org_date_idx on public.jobs (organization_id, work_date desc);
create index jobs_org_status_idx on public.jobs (organization_id, status);
create index jobs_customer_idx on public.jobs (customer_id);
create index jobs_machine_idx on public.jobs (machine_id);
create index jobs_unit_idx on public.jobs (unit_id);
create index jobs_operator_idx on public.jobs (operator_id);
create index jobs_created_by_idx on public.jobs (created_by);

create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Guard: defaults, snapshots, timestamps and the operator rules
-- -----------------------------------------------------------------------------
create function private.prepare_job()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_manager boolean := private.has_role(new.organization_id, array['owner', 'admin', 'fleet_manager']);
  m record;
  c record;
begin
  -- Direct SQL by the service role / migrations has no auth.uid(): trust it.
  if auth.uid() is null then
    is_manager := true;
  end if;

  select default_unit_id, default_rate_paise into m
  from public.machines where id = new.machine_id and organization_id = new.organization_id;

  if tg_op = 'INSERT' then
    if new.unit_id is null then
      new.unit_id := m.default_unit_id;
    end if;
    if not is_manager then
      if new.customer_id is not null then
        raise exception 'operators record the farmer by name' using errcode = '42501';
      end if;
      if new.status = 'cancelled' then
        raise exception 'operators cannot cancel jobs' using errcode = '42501';
      end if;
      -- Operators never set prices: the machine's default rate applies when the unit matches.
      if new.rate_paise is not null
         and (new.unit_id is distinct from m.default_unit_id
              or new.rate_paise is distinct from m.default_rate_paise) then
        raise exception 'operators cannot set rates' using errcode = '42501';
      end if;
    end if;
    if new.rate_paise is null and new.unit_id is not distinct from m.default_unit_id then
      new.rate_paise := m.default_rate_paise;
    end if;
  else
    -- The operator left the business (FK "on delete set null"): only that column changes.
    if new.operator_id is null and old.operator_id is not null
       and not exists (select 1 from public.organization_members om
                       where om.organization_id = old.organization_id and om.user_id = old.operator_id) then
      return new;
    end if;
    if not is_manager then
      if old.status in ('done', 'cancelled') then
        raise exception 'finished jobs can only be changed by a manager' using errcode = '42501';
      end if;
      if new.status = 'cancelled'
         or (old.status = 'in_progress' and new.status = 'booked')
         or new.customer_id is distinct from old.customer_id
         or new.farmer_name is distinct from old.farmer_name
         or new.farmer_phone is distinct from old.farmer_phone
         or new.village is distinct from old.village
         or new.machine_id is distinct from old.machine_id
         or new.operator_id is distinct from old.operator_id
         or new.unit_id is distinct from old.unit_id
         or new.rate_paise is distinct from old.rate_paise
         or new.work_date is distinct from old.work_date
         or new.started_at is distinct from old.started_at
         or new.completed_at is distinct from old.completed_at then
        raise exception 'operators can only start, finish and record quantity' using errcode = '42501';
      end if;
    end if;
  end if;

  -- Snapshot from the linked customer.
  if new.customer_id is not null
     and (tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id) then
    select name, phone, village into c
    from public.customers where id = new.customer_id and organization_id = new.organization_id;
    if found then
      new.farmer_name := c.name;
      new.farmer_phone := c.phone;
      new.village := c.village;
    end if;
  end if;

  -- Status timestamps (server time).
  if new.status in ('in_progress', 'done') and new.started_at is null then
    new.started_at := now();
  end if;
  if new.status = 'done' and new.completed_at is null then
    new.completed_at := now();
  end if;
  if tg_op = 'UPDATE' and new.status in ('booked', 'cancelled') and old.status = 'done' then
    new.completed_at := null;
  end if;

  return new;
end;
$$;

revoke execute on function private.prepare_job() from public;

create trigger jobs_prepare
  before insert or update on public.jobs
  for each row execute function private.prepare_job();

-- -----------------------------------------------------------------------------
-- Audit (ids, statuses and money only — never names, phones or villages)
-- -----------------------------------------------------------------------------
create function private.audit_job_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.organization_id, 'job.created', 'job', new.id,
      jsonb_build_object('status', new.status, 'machine_id', new.machine_id,
                         'offline', new.client_created_at is not null));
  elsif new.status is distinct from old.status then
    perform private.write_audit(new.organization_id, 'job.status_changed', 'job', new.id,
      jsonb_build_object('from', old.status, 'to', new.status, 'amount_paise', new.amount_paise));
  elsif new.amount_paise is distinct from old.amount_paise then
    perform private.write_audit(new.organization_id, 'job.amount_changed', 'job', new.id,
      jsonb_build_object('from_paise', old.amount_paise, 'to_paise', new.amount_paise));
  else
    perform private.write_audit(new.organization_id, 'job.updated', 'job', new.id, '{}'::jsonb);
  end if;
  return new;
end;
$$;

revoke execute on function private.audit_job_change() from public;

create trigger jobs_audit
  after insert or update on public.jobs
  for each row execute function private.audit_job_change();

create function private.audit_customer_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.write_audit(new.organization_id,
    case when tg_op = 'INSERT' then 'customer.created'
         when new.active is distinct from old.active then
           case when new.active then 'customer.reactivated' else 'customer.deactivated' end
         else 'customer.updated' end,
    'customer', new.id, '{}'::jsonb);
  return new;
end;
$$;

revoke execute on function private.audit_customer_change() from public;

create trigger customers_audit
  after insert or update on public.customers
  for each row execute function private.audit_customer_change();

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on public.customers, public.jobs from anon, authenticated;

grant select on public.customers, public.jobs to authenticated;

grant insert (id, organization_id, name, phone, village, notes) on public.customers to authenticated;
grant update (name, phone, village, notes, active) on public.customers to authenticated;

grant insert (id, organization_id, customer_id, farmer_name, farmer_phone, village, machine_id,
              operator_id, unit_id, quantity, rate_paise, bale_count, status, work_date, notes,
              client_created_at)
  on public.jobs to authenticated;
grant update (customer_id, farmer_name, farmer_phone, village, machine_id, operator_id, unit_id,
              quantity, rate_paise, bale_count, status, work_date, notes)
  on public.jobs to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.jobs enable row level security;

create policy customers_select on public.customers
  for select to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager', 'accountant']));
create policy customers_insert on public.customers
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));
create policy customers_update on public.customers
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'fleet_manager']));

create policy jobs_select on public.jobs
  for select to authenticated
  using (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager', 'accountant'])
    or (private.has_role(organization_id, array['operator'])
        and (operator_id = (select auth.uid()) or created_by = (select auth.uid())))
  );
create policy jobs_insert on public.jobs
  for insert to authenticated
  with check (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager'])
    or (private.has_role(organization_id, array['operator']) and operator_id = (select auth.uid()))
  );
create policy jobs_update on public.jobs
  for update to authenticated
  using (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager'])
    or (private.has_role(organization_id, array['operator']) and operator_id = (select auth.uid()))
  )
  with check (
    private.has_role(organization_id, array['owner', 'admin', 'fleet_manager'])
    or (private.has_role(organization_id, array['operator']) and operator_id = (select auth.uid()))
  );
