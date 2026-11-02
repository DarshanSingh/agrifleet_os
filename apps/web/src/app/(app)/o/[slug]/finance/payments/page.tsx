import { listCustomers, listPayments, type Customer } from "@agrifleet/db";
import { formatDateIN, formatINR, paymentModeLabelKey } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { FinanceTabs } from "@/components/costs/finance-tabs";
import { ListFilter } from "@/components/costs/list-filter";
import { VoidButton } from "@/components/costs/void-button";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { listFilters } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("payments.title") };
}

export default async function PaymentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ period?: string; voided?: string }>;
}) {
  const { slug } = await params;
  const f = listFilters(await searchParams);
  const { membership, supabase, can } = await orgPage(slug, "finance:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const [payments, customers] = await Promise.all([
    safe(
      listPayments(supabase, orgId, {
        ...(f.from ? { from: f.from } : {}),
        ...(f.to ? { to: f.to } : {}),
        includeVoided: f.includeVoided,
      }),
    ),
    safe(listCustomers(supabase, orgId, { includeInactive: true, limit: 5000 })),
  ]);
  const byId = new Map<string, Customer>((customers ?? []).map((c) => [c.id, c]));
  const total = (payments ?? []).filter((p) => !p.voidedAt).reduce((a, p) => a + p.amountPaise, 0);
  const base = `/o/${slug}/finance/payments`;

  return (
    <div className="flex flex-col gap-6">
      <FinanceTabs t={t} slug={slug} current="payments" />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("payments.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">{t("payments.subtitle")}</p>
        </div>
        {can("finance:manage") ? (
          <Link
            href={`${base}/new`}
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span> {t("payments.add")}
          </Link>
        ) : null}
      </header>
      <ListFilter
        t={t}
        action={base}
        period={f.period}
        machineId={undefined}
        machines={[]}
        includeVoided={f.includeVoided}
      />
      {payments === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : payments.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="wallet" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("payments.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">{t("payments.empty.body")}</p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {t("payments.count", { count: payments.filter((p) => !p.voidedAt).length })}
            </p>
            <p className="font-semibold text-ink" data-testid="payments-total">
              {t("payments.total", { amount: formatINR(total, locale) })}
            </p>
          </div>
          <ul
            className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface"
            data-testid="payment-list"
          >
            {payments.map((p) => {
              const who = p.customerId
                ? (byId.get(p.customerId)?.name ?? "—")
                : t("payments.forJob");
              return (
                <li
                  key={p.id}
                  className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${p.voidedAt ? "opacity-60" : ""}`}
                >
                  <div className="min-w-0">
                    <p className={`font-semibold text-ink ${p.voidedAt ? "line-through" : ""}`}>
                      {who} · {formatINR(p.amountPaise, locale)}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {[
                        formatDateIN(p.receivedOn, locale),
                        p.mode ? t(paymentModeLabelKey(p.mode)) : null,
                        p.reference,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      {p.jobId ? (
                        <>
                          {" · "}
                          <Link href={`/o/${slug}/jobs/${p.jobId}`} className="underline">
                            {t("payments.forJob")}
                          </Link>
                        </>
                      ) : null}
                    </p>
                    {p.voidedAt ? (
                      <p className="text-sm font-semibold text-danger">{t("entry.voided")}</p>
                    ) : null}
                  </div>
                  {can("finance:manage") && !p.voidedAt ? (
                    <VoidButton
                      locale={locale}
                      orgId={orgId}
                      slug={slug}
                      kind="payment"
                      id={p.id}
                      label={`${who} ${formatDateIN(p.receivedOn, locale)}`}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
