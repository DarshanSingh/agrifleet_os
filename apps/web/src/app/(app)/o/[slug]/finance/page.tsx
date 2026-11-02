import { listExpenseCategories, listExpenses, listMachines } from "@agrifleet/db";
import { formatDateIN, formatINR, paymentModeLabelKey } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { FinanceTabs } from "@/components/costs/finance-tabs";
import { ListFilter } from "@/components/costs/list-filter";
import { VoidButton } from "@/components/costs/void-button";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { expenseCategoryLabel, listFilters } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { machineName } from "@/lib/jobs-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("expenses.title") };
}

export default async function ExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ period?: string; machine?: string; voided?: string }>;
}) {
  const { slug } = await params;
  const f = listFilters(await searchParams);
  const { membership, supabase, can } = await orgPage(slug, "finance:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const canManage = can("finance:manage");

  const [expenses, categories, machines] = await Promise.all([
    safe(
      listExpenses(supabase, orgId, {
        ...(f.from ? { from: f.from } : {}),
        ...(f.to ? { to: f.to } : {}),
        ...(f.machineId ? { machineId: f.machineId } : {}),
        includeVoided: f.includeVoided,
      }),
    ),
    safe(listExpenseCategories(supabase, orgId)),
    safe(listMachines(supabase, orgId, { includeRetired: true })),
  ]);
  const base = `/o/${slug}/finance`;
  const total = (expenses ?? []).filter((e) => !e.voidedAt).reduce((a, e) => a + e.amountPaise, 0);

  return (
    <div className="flex flex-col gap-6">
      <FinanceTabs t={t} slug={slug} current="expenses" />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("expenses.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">{t("expenses.subtitle")}</p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${base}/categories`}
              className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-canvas"
            >
              {t("expenses.categories.manage")}
            </Link>
            <Link
              href={`${base}/new`}
              className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
            >
              <span aria-hidden="true">+</span> {t("expenses.add")}
            </Link>
          </div>
        ) : null}
      </header>

      <ListFilter
        t={t}
        action={base}
        period={f.period}
        machineId={f.machineId}
        machines={(machines ?? []).map((m) => ({ value: m.id, label: m.name }))}
        includeVoided={f.includeVoided}
      />

      {expenses === null || categories === null || machines === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : expenses.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="wallet" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("expenses.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">{t("expenses.empty.body")}</p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {t("expenses.count", { count: expenses.filter((e) => !e.voidedAt).length })}
            </p>
            <p className="font-semibold text-ink" data-testid="expenses-total">
              {t("expenses.total", { amount: formatINR(total, locale) })}
            </p>
          </div>
          <ul
            className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface"
            data-testid="expense-list"
          >
            {expenses.map((e) => {
              const head = expenseCategoryLabel(
                categories.find((c) => c.id === e.categoryId),
                t,
              );
              return (
                <li
                  key={e.id}
                  className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${e.voidedAt ? "opacity-60" : ""}`}
                >
                  <div className="min-w-0">
                    <p className={`font-semibold text-ink ${e.voidedAt ? "line-through" : ""}`}>
                      {head} · {formatINR(e.amountPaise, locale)}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {[
                        formatDateIN(e.spentOn, locale),
                        e.machineId ? machineName(e.machineId, machines, t) : null,
                        e.paidTo,
                        e.paymentMode ? t(paymentModeLabelKey(e.paymentMode)) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {e.notes ? <p className="text-sm text-ink-muted">{e.notes}</p> : null}
                    {e.voidedAt ? (
                      <p className="text-sm font-semibold text-danger">{t("entry.voided")}</p>
                    ) : null}
                  </div>
                  {canManage && !e.voidedAt ? (
                    <VoidButton
                      locale={locale}
                      orgId={orgId}
                      slug={slug}
                      kind="expense"
                      id={e.id}
                      label={`${head} ${formatDateIN(e.spentOn, locale)}`}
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
