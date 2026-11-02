"use client";

import { formatDateIN, ROLE_LABEL_KEYS, type OrgRole } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { inviteSchema, type InviteFormValues, type InviteInput } from "@agrifleet/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createInviteAction, type InviteResult } from "@/app/actions/team";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChoiceCards } from "@/components/ui/choice-cards";
import { TextField } from "@/components/ui/text-field";

interface Props {
  locale: Locale;
  orgId: string;
  orgName: string;
  slug: string;
  /** Roles this user may invite (from packages/domain assignableRoles). */
  roles: readonly OrgRole[];
}

/**
 * Creates a one-time invite link. The link is shown once (only a hash is
 * stored), with Copy and a WhatsApp share link: no paid SMS needed.
 */
export function InvitePanel({ locale, orgId, orgName, slug, roles }: Props) {
  const t = translator(locale);
  const [created, setCreated] = useState<{ link: string; expiresAt: string; role: OrgRole }>();
  const [formError, setFormError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const defaultRole: OrgRole = roles.includes("operator") ? "operator" : (roles[0] ?? "operator");

  const { register, handleSubmit, reset, setError, formState } = useForm<
    InviteFormValues,
    unknown,
    InviteInput
  >({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: defaultRole, label: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    const res: InviteResult = await createInviteAction(orgId, slug, values).catch(
      (): InviteResult => ({ ok: false, formError: "errors.unknown" }),
    );
    if (res.ok) {
      setCreated({ link: res.link, expiresAt: res.expiresAt, role: values.role });
      setCopied(false);
      return;
    }
    for (const [f, k] of Object.entries(res.fieldErrors ?? {})) {
      if (f === "role" || f === "label") setError(f, { message: k });
    }
    setFormError(res.formError);
  });

  if (created) {
    const message = t("team.invite.message", {
      org: orgName,
      role: t(ROLE_LABEL_KEYS[created.role]),
      link: created.link,
    });
    return (
      <div className="flex flex-col gap-4" aria-live="polite">
        <Alert tone="success" title={t("team.invite.ready")}>
          {t("team.invite.once", { date: formatDateIN(created.expiresAt, locale) })}
        </Alert>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
          {t("team.invite.copy")}
          <input
            readOnly
            value={created.link}
            onFocus={(e) => e.currentTarget.select()}
            data-testid="invite-link"
            className="h-12 w-full rounded-[var(--radius-control)] border border-line-strong bg-canvas px-3 font-mono text-sm"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(created.link).then(() => setCopied(true));
            }}
          >
            {copied ? t("team.invite.copied") : t("team.invite.copy")}
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
          >
            {t("team.invite.whatsapp")}
          </a>
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            setCreated(undefined);
            reset({ role: defaultRole, label: "" });
          }}
        >
          {t("team.invite.another")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="danger">{t(formError)}</Alert> : null}
      <ChoiceCards
        legend={t("team.invite.role")}
        columns={roles.length >= 3 ? 3 : 2}
        choices={roles.map((r) => ({ value: r, label: t(ROLE_LABEL_KEYS[r]) }))}
        error={formState.errors.role?.message ? t(formState.errors.role.message) : undefined}
        inputProps={register("role")}
      />
      <TextField
        label={t("team.invite.label")}
        placeholder={t("team.invite.label.placeholder")}
        error={formState.errors.label?.message ? t(formState.errors.label.message) : undefined}
        {...register("label")}
      />
      <Button
        type="submit"
        loading={formState.isSubmitting}
        loadingText={t("team.invite.submitting")}
      >
        {t("team.invite.submit")}
      </Button>
    </form>
  );
}
