import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { getTranslator } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("auth.signUp.title") };
}

export default async function SignUpPage() {
  const { locale, t } = await getTranslator();

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-ink">{t("auth.signUp.title")}</h1>
      <p className="mt-1.5 mb-6 text-ink-muted">{t("auth.signUp.subtitle")}</p>
      <SignUpForm locale={locale} />
    </>
  );
}
