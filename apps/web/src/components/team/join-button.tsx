"use client";

import { translator, type Locale } from "@agrifleet/i18n";
import { useState, useTransition } from "react";
import { acceptInviteAction } from "@/app/actions/team";
import { isRedirect } from "@/components/auth/sign-in-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function JoinButton({
  locale,
  token,
  orgName,
}: {
  locale: Locale;
  token: string;
  orgName: string;
}) {
  const t = translator(locale);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <div className="flex flex-col gap-3">
      {error ? <Alert tone="danger">{t(error)}</Alert> : null}
      <Button
        fullWidth
        loading={pending}
        loadingText={t("join.accepting")}
        onClick={() =>
          start(async () => {
            setError(undefined);
            try {
              const res = await acceptInviteAction(token);
              if (res && !res.ok) setError(res.formError);
            } catch (e) {
              if (isRedirect(e)) throw e;
              setError("errors.unknown");
            }
          })
        }
      >
        {t("join.accept", { org: orgName })}
      </Button>
    </div>
  );
}
