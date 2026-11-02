-- =============================================================================
-- AgriFleet OS — Migration 0010: payments and receivables (udhaar)
--
-- payments: money received from a customer, optionally against one job.
--   * A payment needs a customer or a job. With a job that has a customer,
--     the customer is filled in from the job.
--   * Same-org composite FKs; client ids allowed; voided, never deleted.
--   * Owner, admin and accountant (finance roles) only.
--
-- receivables(org): per customer, work billed (done jobs) − payments = balance,
--   plus done jobs without a customer, each as its own line. SECURITY INVOKER
--   and limited to finance roles, so nobody sees half a picture.
-- =============================================================================

-- jobs needs (id, organization_id) unique for the composite FK below.
alter table public.jobs add constraint jobs_id_org_key unique (id, organization_id);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  customer_id     uuid,
  job_id          uuid,
  received_on     date not null default ((now() at time zone 'Asia/Kolkata')::date),
  amount_paise    bigint not null check (amount_paise between 1 and 1000000000),
  mode            text check (mode is null or mode in ('cash', 'upi', 'bank')),
  reference       text check (reference is null or char_length(reference) <= 60),
  notes           text check (notes is null or char_length(notes) <= 500),
  voided_at       timestamptz,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint payments_customer_same_org
    foreign key (customer_id, organization_id)
    references public.customers (id, organization_id) on delete restrict,
  constraint payments_job_same_org
    foreign key (job_id, organization_id)
    references public.jobs (id, organization_id) on delete restrict,
  constraint payments_has_payer check (customer_id is not null or job_id is not null)
);

create index payments_org_date_idx on public.payments (organization_id, received_on desc);
create index payments_customer_idx on public.payments (customer_id);
create index payments_job_idx on public.payments (job_id);
create index payments_created_by_idx on public.payments (created_by);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function private.set_updated_at();

create trigger payments_guard_voided before update on public.payments
  for each row execute function private.guard_voided();

create function private.prepare_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  job_customer uuid;
begin
  if new.job_id is not null then
    select customer_id into job_customer
    from public.jobs where id = new.job_id and organization_id = new.organization_id;
    if new.customer_id is null then
      new.customer_id := job_customer;
    elsif job_customer is not null and job_customer <> new.customer_id then
      raise exception 'payment customer does not match the job' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.prepare_payment() from public;

create trigger payments_prepare
  before insert on public.payments
  for each row execute function private.prepare_payment();

create trigger payments_audit after insert or update on public.payments
  for each row execute function private.audit_cost_entry('payment');

-- -----------------------------------------------------------------------------
-- Privileges + RLS
-- -----------------------------------------------------------------------------
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant insert (id, organization_id, customer_id, job_id, received_on, amount_paise, mode, reference, notes)
  on public.payments to authenticated;
grant update (voided_at) on public.payments to authenticated;

alter table public.payments enable row level security;

create policy payments_select on public.payments
  for select to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
create policy payments_insert on public.payments
  for insert to authenticated
  with check (private.has_role(organization_id, array['owner', 'admin', 'accountant']));
create policy payments_update on public.payments
  for update to authenticated
  using (private.has_role(organization_id, array['owner', 'admin', 'accountant']))
  with check (private.has_role(organization_id, array['owner', 'admin', 'accountant']));

-- -----------------------------------------------------------------------------
-- Receivables
-- -----------------------------------------------------------------------------
create function public.receivables(p_organization_id uuid)
returns table (
  customer_id     uuid,
  job_id          uuid,
  billed_paise    bigint,
  paid_paise      bigint,
  balance_paise   bigint,
  last_work_on    date,
  last_paid_on    date
)
language sql
stable
security invoker
set search_path = ''
as $$
  with allowed as (
    select private.has_role(p_organization_id, array['owner', 'admin', 'accountant']) as ok
  ),
  -- One line per customer; a done job with no customer is its own line.
  billed as (
    select j.customer_id, case when j.customer_id is null then j.id end as job_id,
           coalesce(j.customer_id, j.id) as k,
           sum(coalesce(j.amount_paise, 0))::bigint as billed, max(j.work_date) as last_work_on
    from public.jobs j
    where j.organization_id = p_organization_id and j.status = 'done'
    group by 1, 2, 3
  ),
  -- A payment counts for the job's current customer if the job was linked later.
  paid as (
    select coalesce(p.customer_id, j.customer_id) as customer_id,
           case when coalesce(p.customer_id, j.customer_id) is null then p.job_id end as job_id,
           coalesce(p.customer_id, j.customer_id, p.job_id) as k,
           sum(p.amount_paise)::bigint as paid, max(p.received_on) as last_paid_on
    from public.payments p
    left join public.jobs j on j.id = p.job_id and j.organization_id = p.organization_id
    where p.organization_id = p_organization_id and p.voided_at is null
    group by 1, 2, 3
  )
  select coalesce(b.customer_id, pd.customer_id),
         coalesce(b.job_id, pd.job_id),
         coalesce(b.billed, 0),
         coalesce(pd.paid, 0),
         coalesce(b.billed, 0) - coalesce(pd.paid, 0),
         b.last_work_on,
         pd.last_paid_on
  from billed b
  full join paid pd on b.k = pd.k
  where (select ok from allowed);
$$;

revoke execute on function public.receivables(uuid) from public, anon;
grant execute on function public.receivables(uuid) to authenticated;
