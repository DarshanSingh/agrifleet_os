"use client";

import { translator, type Locale } from "@agrifleet/i18n";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { setCustomerActiveAction } from "@/app/actions/customers";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function CustomerActiveButton(props: {
  locale: Locale;
  orgId: string;
  slug: string;
  id: string;
  active: boolean;
}) {
  const t = translator(props.locale);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col gap-2">
      {error ? <Alert tone="danger">{t(error)}</Alert> : null}
      <Button
        variant="secondary"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(undefined);
          const res = await setCustomerActiveAction(
            props.orgId,
            props.slug,
            props.id,
            !props.active,
          ).catch(() => ({
            ok: false as const,
            formError: "errors.unknown",
          }));
          setBusy(false);
          if (res.ok) router.refresh();
          else setError(res.formError);
        }}
      >
        {props.active ? t("customers.deactivate") : t("customers.reactivate")}
      </Button>
    </div>
  );
}
