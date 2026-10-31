import type { ReactNode } from "react";
import { BrandLockup } from "@/components/brand-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { getTranslator } from "@/lib/i18n-server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const { locale, t } = await getTranslator();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <BrandLockup />
        <LanguageSwitch locale={locale} />
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-4 sm:items-center sm:px-6">
        <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-sm sm:p-8">
          {children}
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-sm text-ink-muted">{t("app.tagline")}</footer>
    </div>
  );
}
