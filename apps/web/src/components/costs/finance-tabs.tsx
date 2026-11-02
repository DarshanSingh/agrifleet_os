import type { Translate } from "@agrifleet/i18n";
import Link from "next/link";

/** Dues | Payments | Expenses, for finance roles. */
export function FinanceTabs({
  t,
  slug,
  current,
}: {
  t: Translate;
  slug: string;
  current: "dues" | "payments" | "expenses";
}) {
  const tabs = [
    ["dues", `/o/${slug}/finance/dues`, t("finance.tabs.dues")],
    ["payments", `/o/${slug}/finance/payments`, t("finance.tabs.payments")],
    ["expenses", `/o/${slug}/finance`, t("finance.tabs.expenses")],
  ] as const;
  return (
    <nav
      aria-label={t("finance.tabs.label")}
      className="flex flex-wrap gap-2 border-b border-line pb-3"
    >
      {tabs.map(([id, href, label]) => (
        <Link
          key={id}
          href={href}
          aria-current={id === current ? "page" : undefined}
          className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${id === current ? "border-brand-dark bg-brand-dark text-on-brand" : "border-line-strong bg-surface text-ink hover:bg-canvas"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
