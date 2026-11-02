import {
  getCustomer,
  listCatalog,
  listJobs,
  listMachines,
  listPayments,
  listReceivables,
  totalsOf,
} from "@agrifleet/db";
import {
  formatDateIN,
  formatINR,
  formatIndianPhone,
  paymentModeLabelKey,
  whatsAppUrl,
} from "@agrifleet/domain";
import { VoidButton } from "@/components/costs/void-button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerActiveButton } from "@/components/customers/customer-active-button";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { JOB_STATUS_STYLE, jobStatusLabel, machineName, quantityLabel } from "@/lib/jobs-view";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("customers.title") };
}

export default async function CustomerPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase, can } = await orgPage(slug, "customers:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const customer = await getCustomer(supabase, orgId, id);
  if (!customer) notFound();

  const [jobs, machines, catalog] = await Promise.all([
    safe(listJobs(supabase, orgId, { customerId: id })),
    safe(listMachines(supabase, orgId, { includeRetired: true })),
    safe(listCatalog(supabase, orgId)),
  ]);
  const canManage = can("customers:manage");
  const money = can("finance:view");
  const [dues, payments] = money
    ? await Promise.all([
        safe(listReceivables(supabase, orgId)).then(
          (r) => r?.find((x) => x.customerId === id) ?? null,
        ),
        safe(listPayments(supabase, orgId, { customerId: id })),
      ])
    : [null, null];
  const totals = jobs ? totalsOf(jobs) : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/customers`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("customers.back")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-ink">{customer.name}</h1>
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/o/${slug}/jobs/new?customer=${customer.id}`}
                className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
              >
                {t("customers.newJob")}
              </Link>
              <Link
                href={`/o/${slug}/customers/${customer.id}/edit`}
                className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-5 font-semibold text-ink hover:bg-canvas"
              >
                {t("customers.edit")}
              </Link>
            </div>
          ) : null}
        </div>
        {!customer.active ? (
          <p className="mt-2 inline-flex rounded-full bg-canvas px-3 py-1 text-sm font-semibold text-ink-muted">
            {t("customers.inactive")}
          </p>
        ) : null}
      </div>

      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <dl className="divide-y divide-line text-[15px]">
          {(
            [
              [
                t("customers.field.phone"),
                customer.phone ? formatIndianPhone(customer.phone) : t("common.notSet"),
              ],
              [t("customers.field.village"), customer.village ?? t("common.notSet")],
              [t("dashboard.org.created"), formatDateIN(customer.createdAt, locale)],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="text-right font-medium text-ink">
                {k === t("customers.field.phone") && customer.phone ? (
                  <a href={`tel:${customer.phone}`} className="underline">
                    {v}
                  </a>
                ) : (
                  v
                )}
              </dd>
            </div>
          ))}
        </dl>
        {customer.notes ? (
          <p className="mt-3 whitespace-pre-line border-t border-line pt-3 text-ink">
            {customer.notes}
          </p>
        ) : null}
      </section>

      {money ? (
        <section
          className="rounded-[var(--radius-card)] border border-line bg-surface p-5"
          data-testid="customer-account"
        >
          <h2 className="font-semibold text-ink">{t("customers.balance.title")}</h2>
          <dl className="mt-3 grid grid-cols-3 gap-3">
            {(
              [
                [t("dues.billed"), dues?.billedPaise ?? 0],
                [t("dues.paid"), dues?.paidPaise ?? 0],
                [t("dues.balance"), dues?.balancePaise ?? 0],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-[var(--radius-control)] bg-canvas p-3">
                <dt className="text-sm text-ink-muted">{k}</dt>
                <dd className="mt-1 text-xl font-bold text-ink">{formatINR(v, locale)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {can("finance:manage") ? (
              <Link
                href={`/o/${slug}/finance/payments/new?customer=${customer.id}`}
                className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
              >
                {t("payments.add")}
              </Link>
            ) : null}
            {dues && dues.balancePaise > 0 ? (
              <a
                href={whatsAppUrl(
                  customer.phone,
                  t("dues.reminder", {
                    name: customer.name,
                    org: membership.organizationName,
                    amount: formatINR(dues.balancePaise, locale),
                  }),
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-[#1F7A4D] px-5 font-semibold text-white hover:opacity-90"
              >
                {t("dues.remind")}
              </a>
            ) : null}
          </div>
          {payments && payments.length > 0 ? (
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-ink">
                    <span className="font-semibold">{formatINR(p.amountPaise, locale)}</span>
                    <span className="text-sm text-ink-muted">
                      {" · "}
                      {formatDateIN(p.receivedOn, locale)}
                      {p.mode ? ` · ${t(paymentModeLabelKey(p.mode))}` : ""}
                    </span>
                  </span>
                  {can("finance:manage") ? (
                    <VoidButton
                      locale={locale}
                      orgId={orgId}
                      slug={slug}
                      kind="payment"
                      id={p.id}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">{t("customers.jobs.title")}</h2>
          {totals ? (
            <span className="font-semibold text-ink" data-testid="customer-total">
              {t("customers.jobs.total", { amount: formatINR(totals.doneAmountPaise, locale) })}
            </span>
          ) : null}
        </div>
        {jobs === null || machines === null || catalog === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : jobs.length === 0 ? (
          <p className="text-ink-muted">{t("customers.jobs.empty")}</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link
                  href={`/o/${slug}/jobs/${j.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas"
                >
                  <div>
                    <p className="font-medium text-ink">
                      {machineName(j.machineId, machines, t)} · {formatDateIN(j.workDate, locale)}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {quantityLabel(j, catalog.units, t) ?? "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-ink">
                      {j.amountPaise !== null ? formatINR(j.amountPaise, locale) : "—"}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${JOB_STATUS_STYLE[j.status]}`}
                    >
                      {jobStatusLabel(j.status, t)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManage ? (
        <div className="self-start">
          <CustomerActiveButton
            locale={locale}
            orgId={membership.organizationId}
            slug={slug}
            id={customer.id}
            active={customer.active}
          />
        </div>
      ) : null}
    </div>
  );
}
