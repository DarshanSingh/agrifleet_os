import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SimpleHeader } from "@/components/simple-header";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { ONBOARDING_PATH, ORG_COOKIE, orgPath } from "@/lib/routes";
import { getSessionContext } from "@/lib/session";

/**
 * Entry point after sign-in:
 *   no business yet       -> /onboarding
 *   one or more           -> last opened business (cookie) or the first one
 *   memberships failed    -> error state with retry (never guess a business)
 */
export default async function HomePage() {
  const { memberships } = await getSessionContext();

  if (memberships) {
    if (memberships.length === 0) redirect(ONBOARDING_PATH);
    const last = (await cookies()).get(ORG_COOKIE)?.value;
    const target = memberships.find((m) => m.slug === last) ?? memberships[0];
    if (target) redirect(orgPath(target.slug));
  }

  const { locale, t } = await getTranslator();
  return (
    <div className="flex min-h-dvh flex-col">
      <SimpleHeader locale={locale} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Alert tone="danger" title={t("home.loadError")}>
          <Link href="/" className="font-semibold underline underline-offset-4">
            {t("common.retry")}
          </Link>
        </Alert>
      </main>
    </div>
  );
}
