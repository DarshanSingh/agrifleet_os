import { ORG_ROLES } from "@agrifleet/domain";
import { z } from "zod";

/** Creating an invite link. The database re-checks who may invite which role. */
export const inviteSchema = z.object({
  role: z.enum(ORG_ROLES, { error: "validation.team.role.invalid" }),
  label: z
    .string()
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(80, { error: "validation.team.label.tooLong" }))
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
});

export type InviteFormValues = z.input<typeof inviteSchema>;
export type InviteInput = z.output<typeof inviteSchema>;

/** Invite tokens are 64 lowercase hex characters (see migration 0004). */
export const INVITE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

export const TEAM_VALIDATION_KEYS = [
  "validation.team.role.invalid",
  "validation.team.label.tooLong",
] as const;
