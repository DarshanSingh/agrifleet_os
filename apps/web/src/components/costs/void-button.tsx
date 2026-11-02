"use client";

import { translator, type Locale } from "@agrifleet/i18n";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { voidEntryAction } from "@/app/actions/costs";
import { Button } from "@/components/ui/button";

/** Two-step "mark as wrong entry". Voided entries stay visible but aren't counted. */
export function VoidButton(props: {
  locale: Locale;
  orgId: string;
  slug: string;
  kind: "fuel" | "maintenance" | "expense" | "payment";
  id: string;
  label?: string;
}) {
  const t = translator(props.locale);
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {confirm ? (
        <Button
          variant="secondary"
          className="min-h-10 border-danger px-3 text-sm text-danger"
          loading={busy}
          aria-label={props.label ? `${t("entry.confirmVoid")}: ${props.label}` : undefined}
          onClick={async () => {
            setBusy(true);
            const res = await voidEntryAction(props.orgId, props.slug, props.kind, props.id).catch(
              () => ({
                ok: false as const,
                formError: "errors.unknown",
              }),
            );
            setBusy(false);
            if (res.ok) router.refresh();
            else setError(res.formError);
          }}
        >
          {t("entry.confirmVoid")}
        </Button>
      ) : (
        <Button
          variant="ghost"
          className="min-h-10 px-3 text-sm"
          aria-label={props.label ? `${t("entry.void")}: ${props.label}` : undefined}
          onClick={() => setConfirm(true)}
        >
          {t("entry.void")}
        </Button>
      )}
      {error ? (
        <span role="alert" className="text-sm text-danger">
          {t(error)}
        </span>
      ) : null}
    </span>
  );
}
