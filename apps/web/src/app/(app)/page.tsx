import { listMyMemberships, type Membership } from "@agrifleet/db";
import { ROLE_LABEL_KEYS } from "@agrifleet/domain";
import { redirect } from "next/navigation";
import { BrandLockup } from "@/components/brand-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { SignOutButton } from "@/components/sign-out-button";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { LOGIN_PATH } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

/**
 * Signed-in landing page for Milestone 1, task 7.
 * Task 8 adds organization onboarding here; task 9 replaces it with the dashboard.
 */
export default async function HomePage() {
  const { locale, t } = await getTranslator();
  const supabase = await createSupabaseServerClient();

  // Defense in depth: the proxy already redirects, but never trust that alone.
  const user = await getCurrentUser(supabase);
  if (!user) redirect(LOGIN_PATH);

  const [profile, memberships] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    listMyMemberships(supabase).then(
      (data): { ok: true; data: readonly Membership[] } => ({ ok: true, data }),
      (): { ok: false } => ({ ok: false }),
    ),
  ]);

  const name = profile.data?.full_name?.trim() || user.email || "";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BrandLockup />
          <div className="flex items-center gap-2">
            <LanguageSwitch locale={locale} />
            <SignOutButton locale={locale} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t("home.greeting", { name })}
        </h1>
        {user.email ? (
          <p className="mt-1 text-ink-muted">{t("home.signedInAs", { email: user.email })}</p>
        ) : null}

        <section className="mt-8">
          {!memberships.ok ? (
            <Alert tone="danger">{t("home.loadError")}</Alert>
          ) : memberships.data.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-ink">{t("home.noOrg.title")}</h2>
              <p className="mt-2 max-w-prose text-ink-muted">{t("home.noOrg.body")}</p>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-ink">{t("home.orgs.title")}</h2>
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
                {memberships.data.map((m) => (
                  <li
                    key={m.organizationId}
                    className="flex items-center justify-between gap-4 px-4 py-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{m.organizationName}</p>
                      <p className="truncate text-sm text-ink-muted">{m.slug}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-brand-tint px-3 py-1 text-sm font-semibold text-brand-dark">
                      {t(ROLE_LABEL_KEYS[m.role])}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
