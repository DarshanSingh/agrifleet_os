"use client";

import { translator, type Locale } from "@agrifleet/i18n";
import { catalogNameSchema } from "@agrifleet/validation";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { addExpenseCategoryAction, setExpenseCategoryActiveAction } from "@/app/actions/costs";
import { addCatalogItemAction, setCatalogItemActiveAction } from "@/app/actions/machines";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export interface CatalogRow {
  id: string;
  label: string;
  active: boolean;
}

interface Props {
  locale: Locale;
  orgId: string;
  slug: string;
  /** Machine types, billing units, or expense heads. */
  kind: "category" | "unit" | "expense";
  title: string;
  newLabel: string;
  items: readonly CatalogRow[];
}

/** Add custom machine types / billing units, and hide or show existing ones. */
export function CatalogEditor({ locale, orgId, slug, kind, title, newLabel, items }: Props) {
  const t = translator(locale);
  const router = useRouter();
  const inputId = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const [adding, startAdding] = useTransition();

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    const parsed = catalogNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "errors.invalidInput");
      return;
    }
    startAdding(async () => {
      const res = await (
        kind === "expense"
          ? addExpenseCategoryAction(orgId, slug, parsed.data)
          : addCatalogItemAction(orgId, slug, kind, parsed.data)
      ).catch(() => ({
        ok: false as const,
        formError: "errors.unknown",
      }));
      if (res.ok) {
        setName("");
        router.refresh();
      } else setError(res.formError);
    });
  };

  const toggle = async (row: CatalogRow) => {
    setError(undefined);
    setBusyId(row.id);
    const res = await (
      kind === "expense"
        ? setExpenseCategoryActiveAction(orgId, slug, row.id, !row.active)
        : setCatalogItemActiveAction(orgId, slug, kind, row.id, !row.active)
    ).catch(() => ({
      ok: false as const,
      formError: "errors.unknown",
    }));
    setBusyId(undefined);
    if (res.ok) router.refresh();
    else setError(res.formError);
  };

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="rounded-[var(--radius-card)] border border-line bg-surface p-5"
    >
      <h2 id={`${inputId}-title`} className="text-lg font-semibold text-ink">
        {title}
      </h2>
      {error ? (
        <div className="mt-3">
          <Alert tone="danger">{t(error)}</Alert>
        </div>
      ) : null}
      <ul className="mt-3 divide-y divide-line">
        {items.map((row) => (
          <li key={row.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
            <span className={row.active ? "font-medium text-ink" : "text-ink-muted line-through"}>
              {row.label}
              {!row.active ? (
                <span className="sr-only"> ({t("machines.catalog.hidden")})</span>
              ) : null}
            </span>
            <Button
              variant="ghost"
              loading={busyId === row.id}
              onClick={() => void toggle(row)}
              aria-label={`${row.active ? t("machines.catalog.hide") : t("machines.catalog.show")}: ${row.label}`}
            >
              {row.active ? t("machines.catalog.hide") : t("machines.catalog.show")}
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} noValidate className="mt-4 flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold text-ink">
          {newLabel}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            className="h-12 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3.5 text-base text-ink focus:border-brand-dark focus:outline-none focus-visible:outline-3 focus-visible:outline-brand"
          />
          <Button type="submit" variant="secondary" loading={adding}>
            {t("machines.catalog.add")}
          </Button>
        </div>
      </form>
    </section>
  );
}
