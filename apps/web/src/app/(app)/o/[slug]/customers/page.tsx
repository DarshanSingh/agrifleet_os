import { listCustomers, type Customer } from "@agrifleet/db";
import { formatIndianPhone } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { NavIcon } from "@/components/shell/nav-icon";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("customers.title") };
}

export default async function CustomersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; inactive?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase, can } = await orgPage(slug, "customers:view");
  const { t } = await getTranslator();
  const q = typeof sp.q === "string" ? sp.q.slice(0, 40) : "";
  const showInactive = sp.inactive === "1";
  const customers: readonly Customer[] | null = await safe(
    listCustomers(supabase, membership.organizationId, {
      search: q,
      includeInactive: showInactive,
    }),
  );
  const base = `/o/${slug}/customers`;
  const canManage = can("customers:manage");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {t("customers.title")}
          </h1>
          <p className="mt-1 max-w-prose text-ink-muted">{t("customers.subtitle")}</p>
        </div>
        {canManage ? (
          <Link
            href={`${base}/new`}
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            <span aria-hidden="true">+</span> {t("customers.add")}
          </Link>
        ) : null}
      </header>

      <form role="search" className="flex gap-2" action={base}>
        <label htmlFor="customer-search" className="sr-only">
          {t("customers.search")}
        </label>
        <input
          id="customer-search"
          name="q"
          defaultValue={q}
          placeholder={t("customers.search")}
          className="h-12 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3.5 text-base text-ink focus:border-brand-dark focus:outline-none focus-visible:outline-3 focus-visible:outline-brand"
        />
        {showInactive ? <input type="hidden" name="inactive" value="1" /> : null}
        <button
          type="submit"
          className="min-h-12 rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-canvas"
        >
          {t("customers.searchButton")}
        </button>
      </form>

      {customers === null ? (
        <Alert tone="danger">{t("errors.unknown")}</Alert>
      ) : customers.length === 0 && !q ? (
        <section className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
            <NavIcon name="users" className="size-6" />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">{t("customers.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-prose text-ink-muted">{t("customers.empty.body")}</p>
          {canManage ? (
            <Link
              href={`${base}/new`}
              className="mt-4 inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
            >
              {t("customers.add")}
            </Link>
          ) : null}
        </section>
      ) : customers.length === 0 ? (
        <p className="text-ink-muted">{t("customers.noResults", { q })}</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-ink-muted">
              {t("customers.count", { count: customers.length })}
            </p>
            <Link
              href={
                showInactive
                  ? `${base}${q ? `?q=${encodeURIComponent(q)}` : ""}`
                  : `${base}?inactive=1${q ? `&q=${encodeURIComponent(q)}` : ""}`
              }
              className="text-sm font-semibold text-brand-dark underline"
            >
              {showInactive ? t("customers.hideInactive") : t("customers.showInactive")}
            </Link>
          </div>
          <ul
            className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface"
            data-testid="customer-list"
          >
            {customers.map((c) => (
              <li key={c.id}>
                <Link
                  href={`${base}/${c.id}`}
                  className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-canvas"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{c.name}</p>
                    <p className="text-sm text-ink-muted">
                      {[c.village, c.phone ? formatIndianPhone(c.phone) : null]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </div>
                  {!c.active ? (
                    <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-ink-muted">
                      {t("customers.inactive")}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
