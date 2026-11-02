"use client";

import { ROLE_LABEL_KEYS, type OrgRole } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { useState, useTransition } from "react";
import {
  changeRoleAction,
  removeMemberAction,
  revokeInviteAction,
  setStatusAction,
  type TeamResult,
} from "@/app/actions/team";
import { Spinner } from "@/components/ui/spinner";

const SMALL_BTN =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold disabled:opacity-60";

function useAction(locale: Locale) {
  const t = translator(locale);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (fn: () => Promise<TeamResult>) =>
    start(async () => {
      setError(undefined);
      const res = await fn().catch((): TeamResult => ({ ok: false, formError: "errors.unknown" }));
      if (!res.ok) setError(res.formError);
    });
  return { t, pending, error, run };
}

/** Role / suspend / remove for one member. Only rendered when the viewer may manage that member. */
export function MemberActions({
  locale,
  slug,
  memberId,
  name,
  role,
  status,
  assignable,
}: {
  locale: Locale;
  slug: string;
  memberId: string;
  name: string;
  role: OrgRole;
  status: "active" | "suspended";
  assignable: readonly OrgRole[];
}) {
  const { t, pending, error, run } = useAction(locale);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`${t("team.action.changeRole")}: ${name}`}
          value={role}
          disabled={pending}
          onChange={(e) => run(() => changeRoleAction(memberId, e.target.value, slug))}
          className="min-h-11 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm"
        >
          {assignable.map((r) => (
            <option key={r} value={r}>
              {t(ROLE_LABEL_KEYS[r])}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(() => setStatusAction(memberId, status === "active" ? "suspended" : "active", slug))
          }
          className={`${SMALL_BTN} border-line-strong bg-surface text-ink hover:bg-canvas`}
        >
          {status === "active" ? t("team.action.suspend") : t("team.action.reactivate")}
        </button>
        {confirming ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => removeMemberAction(memberId, slug))}
            className={`${SMALL_BTN} border-danger bg-danger text-white hover:opacity-90`}
          >
            {t("team.action.confirmRemove")}
          </button>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirming(true)}
            className={`${SMALL_BTN} border-danger/40 bg-surface text-danger hover:bg-danger-tint`}
          >
            {t("team.action.remove")}
          </button>
        )}
        {pending ? <Spinner className="size-4 text-ink-muted" /> : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}

export function RevokeInviteButton({
  locale,
  slug,
  invitationId,
}: {
  locale: Locale;
  slug: string;
  invitationId: string;
}) {
  const { t, pending, error, run } = useAction(locale);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => revokeInviteAction(invitationId, slug))}
        className={`${SMALL_BTN} border-line-strong bg-surface text-ink hover:bg-canvas`}
      >
        {pending ? <Spinner className="size-4" /> : null}
        {t("team.pending.revoke")}
      </button>
      {error ? <p className="text-sm text-danger">{t(error)}</p> : null}
    </div>
  );
}
