import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getTranslator } from "@/lib/i18n-server";
import { safeNextPath } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("auth.signIn.title") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await getTranslator();
  const params = await searchParams;
  const next = safeNextPath(first(params["next"]));
  const errorKey = first(params["error"]) === "callback" ? "auth.error.callbackFailed" : undefined;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-ink">{t("auth.signIn.title")}</h1>
      <p className="mt-1.5 mb-6 text-ink-muted">{t("auth.signIn.subtitle")}</p>
      <SignInForm locale={locale} next={next} initialErrorKey={errorKey} />
    </>
  );
}
