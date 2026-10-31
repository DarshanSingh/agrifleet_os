"use client";

import { LOCALES, translate, type Locale } from "@agrifleet/i18n";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocaleAction } from "@/app/actions/auth";

export function LanguageSwitch({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (next: Locale) => {
    if (next === locale) return;
    startTransition(async () => {
      await setLocaleAction(next);
      router.refresh();
    });
  };

  return (
    <div
      role="group"
      aria-label={translate(locale, "lang.label")}
      aria-busy={pending || undefined}
      className="inline-flex rounded-full border border-line bg-surface p-1"
    >
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          onClick={() => choose(l)}
          aria-pressed={l === locale}
          disabled={pending}
          className={[
            "min-h-10 min-w-16 rounded-full px-3 text-sm font-semibold transition-colors",
            l === locale ? "bg-brand-dark text-on-brand" : "text-ink-muted hover:text-ink",
          ].join(" ")}
        >
          {translate(l, `lang.${l}`)}
        </button>
      ))}
    </div>
  );
}
