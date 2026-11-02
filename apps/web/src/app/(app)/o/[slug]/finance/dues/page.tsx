import { formatDateIN, formatINR, whatsAppUrl } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { FinanceTabs } from "@/components/costs/finance-tabs";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { loadDues } from "@/lib/dues-view";
import { getTranslator } from "@/lib/i18n-server";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("dues.title") };
}

export default async function DuesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ settled?: string }>;
}) {
  const { slug } = await params;
  const showSettled = (await searchParams).settled === "1";
  const { membership, supabase, can } = await orgPage(slug, "finance:view");
  const { locale, t } = await getTranslator();
  const lines = await safe(loadDues(supabase, membership.organizationId));
  const base = `/o/${slug}/finance`;
  const total = (lines ?? []).reduce((a, l) => a + Math.max(0, l.balancePaise), 0);
  const shown = (lines ?? []).filter((l) => showSettled || l.balancePaise !== 0);

  return (
    <div className="flex flex-col gap-6">
      <FinanceTabs t={t} slug={slug} current="dues" />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("dues.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">{t("dues.subtitle")}</p>
        </div>
        {can("finance:manage") ? (
          <Link
            href={`${base}/payments/new`}
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span> {t("payments.add")}
          </Link>
        ) : null}
      </header>

      {lines === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : lines.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="wallet" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("dues.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">{t("dues.empty.body")}</p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xl font-bold text-ink" data-testid="dues-total">
              {t("dues.total", { amount: formatINR(total, locale) })}
            </p>
            <Link
              href={showSettled ? `${base}/dues` : `${base}/dues?settled=1`}
              className="text-sm font-semibold text-brand-dark underline"
            >
              {showSettled ? t("dues.hideSettled") : t("dues.showSettled")}
            </Link>
          </div>
          <ul className="flex flex-col gap-3" data-testid="dues-list">
            {shown.map((l) => {
              const key = l.customerId ?? l.jobId ?? l.name;
              const reminder = t("dues.reminder", {
                name: l.name,
                org: membership.organizationName,
                amount: formatINR(l.balancePaise, locale),
              });
              return (
                <li
                  key={key}
                  className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold text-ink">
                      {l.customerId ? (
                        <Link
                          href={`/o/${slug}/customers/${l.customerId}`}
                          className="hover:underline"
                        >
                          {l.name}
                        </Link>
                      ) : (
                        <Link href={`/o/${slug}/jobs/${l.jobId}`} className="hover:underline">
                          {l.name}{" "}
                          <span className="text-sm font-normal text-ink-muted">
                            {t("dues.noCustomer")}
                          </span>
                        </Link>
                      )}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {[
                        l.village,
                        `${t("dues.billed")} ${formatINR(l.billedPaise, locale)}`,
                        `${t("dues.paid")} ${formatINR(l.paidPaise, locale)}`,
                        l.lastWorkOn
                          ? t("dues.lastWork", { date: formatDateIN(l.lastWorkOn, locale) })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <p
                      className={`text-lg font-bold ${l.balancePaise > 0 ? "text-danger" : "text-success"}`}
                    >
                      {l.balancePaise > 0
                        ? `${t("dues.balance")} ${formatINR(l.balancePaise, locale)}`
                        : l.balancePaise < 0
                          ? `${t("dues.advance")} ${formatINR(-l.balancePaise, locale)}`
                          : t("dues.settled")}
                    </p>
                    {l.balancePaise > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {can("finance:manage") ? (
                          <Link
                            href={
                              l.customerId
                                ? `${base}/payments/new?customer=${l.customerId}`
                                : `${base}/payments/new?job=${l.jobId}`
                            }
                            className="inline-flex min-h-10 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm font-semibold text-ink hover:bg-canvas"
                          >
                            {t("payments.add")}
                          </Link>
                        ) : null}
                        <a
                          href={whatsAppUrl(l.phone, reminder)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-10 items-center rounded-[var(--radius-control)] bg-[#1F7A4D] px-3 text-sm font-semibold text-white hover:opacity-90"
                        >
                          {t("dues.remind")}
                        </a>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
