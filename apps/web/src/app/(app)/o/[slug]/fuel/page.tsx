import { listFuel, listMachines, listMembers, type Member } from "@agrifleet/db";
import { formatDateIN, formatINR, pricePerLitrePaise } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { ListFilter } from "@/components/costs/list-filter";
import { VoidButton } from "@/components/costs/void-button";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { litresLabel, listFilters } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { machineName, operatorName } from "@/lib/jobs-view";
import { orgPageAny, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("fuel.title") };
}

export default async function FuelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ period?: string; machine?: string; voided?: string }>;
}) {
  const { slug } = await params;
  const f = listFilters(await searchParams);
  const { membership, supabase, can } = await orgPageAny(slug, ["fuel:view", "fuel:log"]);
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const isManager = can("jobs:manage");
  const showMoney = isManager || can("finance:view");

  const [entries, machines, members] = await Promise.all([
    safe(
      listFuel(supabase, orgId, {
        ...(f.from ? { from: f.from } : {}),
        ...(f.to ? { to: f.to } : {}),
        ...(f.machineId ? { machineId: f.machineId } : {}),
        includeVoided: f.includeVoided,
      }),
    ),
    safe(listMachines(supabase, orgId, { includeRetired: true })),
    safe(listMembers(supabase, orgId)).then((m): readonly Member[] | null => m),
  ]);
  const base = `/o/${slug}/fuel`;
  const counted = entries?.filter((e) => !e.voidedAt) ?? [];
  const litres = counted.reduce((a, e) => a + e.litres, 0);
  const amount = counted.reduce((a, e) => a + (e.amountPaise ?? 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("fuel.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">
            {isManager ? t("fuel.subtitle") : t("fuel.subtitle.operator")}
          </p>
        </div>
        {can("fuel:log") ? (
          <Link
            href={`${base}/new`}
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span> {t("fuel.add")}
          </Link>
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

      {entries === null || machines === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : entries.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="fuel" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("fuel.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">{t("fuel.empty.body")}</p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-ink-muted">{t("fuel.count", { count: counted.length })}</p>
            <p className="font-semibold text-ink" data-testid="fuel-total">
              {showMoney
                ? t("fuel.total", {
                    litres: String(Math.round(litres * 100) / 100),
                    amount: formatINR(amount, locale),
                  })
                : litresLabel(litres, t)}
            </p>
          </div>
          <ul
            className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface"
            data-testid="fuel-list"
          >
            {entries.map((e) => {
              const per = pricePerLitrePaise(e.amountPaise, e.litres);
              return (
                <li
                  key={e.id}
                  className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${e.voidedAt ? "opacity-60" : ""}`}
                >
                  <div className="min-w-0">
                    <p className={`font-semibold text-ink ${e.voidedAt ? "line-through" : ""}`}>
                      {machineName(e.machineId, machines, t)} · {litresLabel(e.litres, t)}
                      {showMoney && e.amountPaise !== null
                        ? ` · ${formatINR(e.amountPaise, locale)}`
                        : ""}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {formatDateIN(e.filledOn, locale)}
                      {isManager ? ` · ${operatorName(e.operatorId, members, t)}` : ""}
                      {showMoney && per !== null
                        ? ` · ${t("fuel.perLitre", { rate: formatINR(per, locale) })}`
                        : ""}
                      {e.meterReading !== null ? ` · ${e.meterReading}` : ""}
                      {e.station ? ` · ${e.station}` : ""}
                    </p>
                    {e.voidedAt ? (
                      <p className="text-sm font-semibold text-danger">{t("entry.voided")}</p>
                    ) : null}
                  </div>
                  {isManager && !e.voidedAt ? (
                    <VoidButton
                      locale={locale}
                      orgId={orgId}
                      slug={slug}
                      kind="fuel"
                      id={e.id}
                      label={`${machineName(e.machineId, machines, t)} ${formatDateIN(e.filledOn, locale)}`}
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
