"use client";

import { translate, type Locale } from "@agrifleet/i18n";
import { useFormStatus } from "react-dom";
import { signOutAction } from "@/app/actions/auth";
import { Button } from "./ui/button";

function Submit({ locale }: { locale: Locale }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="secondary"
      loading={pending}
      loadingText={translate(locale, "auth.signingOut")}
    >
      {translate(locale, "auth.signOut")}
    </Button>
  );
}

export function SignOutButton({ locale }: { locale: Locale }) {
  return (
    <form action={signOutAction}>
      <Submit locale={locale} />
    </form>
  );
}
