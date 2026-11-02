import { listMembers, listOpenInvitations, type Invitation, type Member } from "@agrifleet/db";
import { assignableRoles, formatDateIN, hasPermission, ROLE_LABEL_KEYS } from "@agrifleet/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvitePanel } from "@/components/team/invite-panel";
import { MemberActions, RevokeInviteButton } from "@/components/team/member-actions";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { getOrgContext } from "@/lib/org-context";
import { getSessionContext } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("team.title") };
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership } = await getOrgContext(slug);
  if (!hasPermission(membership.role, "members:view")) notFound();

  const { supabase } = await getSessionContext();
  const { locale, t } = await getTranslator();
  const canManage = hasPermission(membership.role, "members:manage");
  const assignable = assignableRoles(membership.role);

  const [members, invitations] = await Promise.all([
    listMembers(supabase, membership.organizationId).then(
      (d): readonly Member[] | null => d,
      () => null,
    ),
    canManage
      ? listOpenInvitations(supabase, membership.organizationId).then(
          (d): readonly Invitation[] | null => d,
          () => null,
        )
      : Promise.resolve([] as readonly Invitation[]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t("team.title")}
        </h1>
        <p className="mt-1 max-w-prose text-ink-muted">{t("team.subtitle")}</p>
      </header>

      {canManage ? (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold text-ink">{t("team.invite.title")}</h2>
          <InvitePanel
            locale={locale}
            orgId={membership.organizationId}
            orgName={membership.organizationName}
            slug={slug}
            roles={assignable}
          />
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-ink">{t("team.members.title")}</h2>
          {members ? (
            <span className="text-sm text-ink-muted">
              {t("team.count", { count: members.length })}
            </span>
          ) : null}
        </div>
        {members === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
            {members.map((m) => {
              const manageable = canManage && !m.isMe && assignable.includes(m.role);
              return (
                <li
                  key={m.memberId}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {m.fullName || "—"}
                      {m.isMe ? (
                        <span className="ml-2 text-sm font-normal text-ink-muted">
                          ({t("team.you")})
                        </span>
                      ) : null}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                      <span className="rounded-full bg-brand-tint px-2.5 py-0.5 font-semibold text-brand-dark">
                        {t(ROLE_LABEL_KEYS[m.role])}
                      </span>
                      {m.status === "suspended" ? (
                        <span className="rounded-full bg-warning-tint px-2.5 py-0.5 font-semibold text-warning">
                          {t("team.status.suspended")}
                        </span>
                      ) : null}
                      {m.phone ? (
                        <a href={`tel:${m.phone}`} className="underline-offset-4 hover:underline">
                          {m.phone}
                        </a>
                      ) : null}
                    </p>
                  </div>
                  {manageable ? (
                    <MemberActions
                      locale={locale}
                      slug={slug}
                      memberId={m.memberId}
                      name={m.fullName}
                      role={m.role}
                      status={m.status}
                      assignable={assignable}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canManage ? (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-ink">{t("team.pending.title")}</h2>
          {invitations === null ? (
            <Alert tone="danger">{t("errors.unknown")}</Alert>
          ) : invitations.length === 0 ? (
            <p className="text-ink-muted">{t("team.pending.empty")}</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
              {invitations.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {i.label ?? t(ROLE_LABEL_KEYS[i.role])}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {t(ROLE_LABEL_KEYS[i.role])} ·{" "}
                      {t("team.pending.expires", { date: formatDateIN(i.expiresAt, locale) })}
                    </p>
                  </div>
                  {assignable.includes(i.role) ? (
                    <RevokeInviteButton locale={locale} slug={slug} invitationId={i.id} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
