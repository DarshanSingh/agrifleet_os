import { statusLabelKey } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { categoryLabel, isUuid, rateLabel } from "@/lib/machines-view";
import { listCatalog, listMachines, machinesContext, safe } from "./data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("machines.title") };
}

const STATUS_STYLE = {
  active: "bg-success-tint text-success",
  in_repair: "bg-warning-tint text-ink",
  retired: "bg-canvas text-ink-muted",
} as const;

export default async function MachinesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string; retired?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase, canManage } = await machinesContext(slug);
  const { locale, t } = await getTranslator();
  const showRetired = sp.retired === "1";
  const typeFilter = isUuid(sp.type) ? sp.type : undefined;

  const [machines, catalog] = await Promise.all([
    safe(listMachines(supabase, membership.organizationId, { includeRetired: showRetired })),
    safe(listCatalog(supabase, membership.organizationId)),
  ]);
  const base = `/o/${slug}/machines`;
  const href = (type: string | undefined, retired: boolean) => {
    const q = new URLSearchParams();
    if (type) q.set("type", type);
    if (retired) q.set("retired", "1");
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };

  const header = (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t("machines.title")}
        </h1>
        <p className="mt-1 max-w-prose text-ink-muted">{t("machines.subtitle")}</p>
      </div>
      {canManage ? (
        <div className="flex gap-2">
          <Link
            href={`${base}/catalog`}
            className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-canvas"
          >
            {t("machines.catalog.manage")}
          </Link>
          <Link
            href={`${base}/new`}
            className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span> {t("machines.add")}
          </Link>
        </div>
      ) : null}
    </header>
  );

  if (machines === null || catalog === null) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      </div>
    );
  }

  const usedCategoryIds = new Set(machines.map((m) => m.categoryId));
  const filterCats = catalog.categories.filter((c) => usedCategoryIds.has(c.id));
  const shown = typeFilter ? machines.filter((m) => m.categoryId === typeFilter) : machines;

  return (
    <div className="flex flex-col gap-6">
      {header}

      {machines.length === 0 && !showRetired ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="tractor" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("machines.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">
            {canManage ? t("machines.empty.body") : t("machines.empty.viewer")}
          </p>
          {canManage ? (
            <Link
              href={`${base}/new`}
              className="mt-4 inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
            >
              {t("machines.add")}
            </Link>
          ) : null}
          <p className="mt-4">
            <Link
              href={href(undefined, true)}
              className="text-sm font-semibold text-brand-dark underline"
            >
              {t("machines.showRetired")}
            </Link>
          </p>
        </section>
      ) : (
        <>
          <nav
            aria-label={t("machines.filter.label")}
            className="-mx-1 flex flex-wrap items-center gap-2"
          >
            {[
              { id: undefined, label: t("machines.filter.all") },
              ...filterCats.map((c) => ({ id: c.id, label: categoryLabel(c, t) })),
            ].map((f) => {
              const active = f.id === typeFilter;
              return (
                <Link
                  key={f.id ?? "all"}
                  href={href(f.id, showRetired)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${active ? "border-brand-dark bg-brand-dark text-on-brand" : "border-line-strong bg-surface text-ink hover:bg-canvas"}`}
                >
                  {f.label}
                </Link>
              );
            })}
            <Link
              href={href(typeFilter, !showRetired)}
              className="ml-auto text-sm font-semibold text-brand-dark underline"
            >
              {showRetired ? t("machines.hideRetired") : t("machines.showRetired")}
            </Link>
          </nav>

          <p className="text-sm text-ink-muted">{t("machines.count", { count: shown.length })}</p>

          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="machine-list">
            {shown.map((m) => (
              <li key={m.id}>
                <Link
                  href={`${base}/${m.id}`}
                  className="flex h-full flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-brand-dark"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-lg font-semibold text-ink">{m.name}</p>
                      <p className="text-sm text-ink-muted">
                        {categoryLabel(
                          catalog.categories.find((c) => c.id === m.categoryId),
                          t,
                        )}
                        {m.registrationNo ? ` · ${m.registrationNo}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[m.status]}`}
                    >
                      {t(statusLabelKey(m.status))}
                    </span>
                  </div>
                  <p className="text-[15px] font-medium text-ink">
                    {rateLabel(m, catalog.units, t, locale)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
