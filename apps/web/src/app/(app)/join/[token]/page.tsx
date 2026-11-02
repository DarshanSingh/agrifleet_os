import { previewInvitation, type InvitationPreview } from "@agrifleet/db";
import { ROLE_LABEL_KEYS } from "@agrifleet/domain";
import { INVITE_TOKEN_PATTERN } from "@agrifleet/validation";
import type { Metadata } from "next";
import Link from "next/link";
import { JoinButton } from "@/components/team/join-button";
import { SimpleHeader } from "@/components/simple-header";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { getSessionContext } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  // The token never goes into the title, history titles or analytics.
  return { title: t("join.title"), referrer: "no-referrer" };
}

const STATUS_KEY = {
  used: "join.status.used",
  expired: "join.status.expired",
  revoked: "join.status.revoked",
} as const;

/** Invite landing page. Signed-out visitors are sent to login/sign-up first and returned here. */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { locale, t } = await getTranslator();
  const { supabase } = await getSessionContext();

  let preview: InvitationPreview | null | "error" = null;
  if (INVITE_TOKEN_PATTERN.test(token)) {
    preview = await previewInvitation(supabase, token).catch(() => "error" as const);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <SimpleHeader locale={locale} />
      <main className="flex flex-1 justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold text-ink">{t("join.title")}</h1>
          <div className="mt-5 flex flex-col gap-5">
            {preview === "error" ? (
              <Alert tone="danger">{t("errors.unknown")}</Alert>
            ) : preview === null ? (
              <Alert tone="danger">{t("join.status.invalid")}</Alert>
            ) : preview.status !== "valid" ? (
              <Alert tone="danger">{t(STATUS_KEY[preview.status])}</Alert>
            ) : (
              <>
                <p className="text-lg text-ink">
                  {t("join.prompt", {
                    org: preview.organizationName,
                    role: t(ROLE_LABEL_KEYS[preview.role]),
                  })}
                </p>
                <JoinButton locale={locale} token={token} orgName={preview.organizationName} />
              </>
            )}
            <Link
              href="/"
              className="text-center font-semibold text-brand-dark underline-offset-4 hover:underline"
            >
              {t("join.home")}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
