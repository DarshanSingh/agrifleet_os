import type { Locale } from "@agrifleet/i18n";
import { BrandLockup } from "./brand-mark";
import { LanguageSwitch } from "./language-switch";
import { SignOutButton } from "./sign-out-button";

/** Header for signed-in pages outside an organization (home, onboarding). */
export function SimpleHeader({ locale }: { locale: Locale }) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <BrandLockup />
        <div className="flex items-center gap-2">
          <LanguageSwitch locale={locale} />
          <SignOutButton locale={locale} />
        </div>
      </div>
    </header>
  );
}
