import { isOrgRole, type OrgRole } from "@agrifleet/domain";
import { inviteSchema, type InviteFormValues } from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import { DbError, toDbError, type SupabaseLikeError } from "./errors";

export interface Member {
  readonly memberId: string;
  readonly userId: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly role: OrgRole;
  readonly status: "active" | "suspended";
  readonly joinedAt: string;
  readonly isMe: boolean;
}

export interface Invitation {
  readonly id: string;
  readonly role: OrgRole;
  readonly label: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface CreatedInvitation {
  readonly id: string;
  /** Shown once. Only a hash is stored; it can't be recovered later. */
  readonly token: string;
  readonly expiresAt: string;
}

export type InvitationStatus = "valid" | "used" | "expired" | "revoked";

export interface InvitationPreview {
  readonly organizationName: string;
  readonly role: OrgRole;
  readonly status: InvitationStatus;
}

const fail = (error: SupabaseLikeError, overrides: Record<string, DbError["code"]> = {}): never => {
  const code = error.code ?? "";
  if (overrides[code]) throw new DbError(overrides[code], { sourceCode: code });
  throw toDbError(error);
};

/** The organization's roster as the caller is allowed to see it (RLS applies). */
export async function listMembers(
  client: AgriFleetClient,
  organizationId: string,
): Promise<readonly Member[]> {
  const { data, error } = await client.rpc("list_members", { p_organization_id: organizationId });
  if (error) fail(error);
  return (data ?? []).flatMap((r) =>
    isOrgRole(r.role)
      ? [
          {
            memberId: r.member_id,
            userId: r.user_id,
            fullName: r.full_name,
            phone: r.phone,
            role: r.role,
            status: r.status === "active" ? "active" : "suspended",
            joinedAt: r.joined_at,
            isMe: r.is_me,
          } as const,
        ]
      : [],
  );
}

/** Open (unused, unrevoked, unexpired) invitations. Owners/admins only, by RLS. */
export async function listOpenInvitations(
  client: AgriFleetClient,
  organizationId: string,
): Promise<readonly Invitation[]> {
  const { data, error } = await client
    .from("organization_invitations")
    .select("id, role, label, created_at, expires_at")
    .eq("organization_id", organizationId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) fail(error);
  return (data ?? []).flatMap((r) =>
    isOrgRole(r.role)
      ? [
          {
            id: r.id,
            role: r.role,
            label: r.label,
            createdAt: r.created_at,
            expiresAt: r.expires_at,
          },
        ]
      : [],
  );
}

export async function createInvitation(
  client: AgriFleetClient,
  organizationId: string,
  values: InviteFormValues,
): Promise<CreatedInvitation> {
  const parsed = inviteSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    throw new DbError("invalid_input", { fieldErrors });
  }
  const args: { p_organization_id: string; p_role: string; p_label?: string } = {
    p_organization_id: organizationId,
    p_role: parsed.data.role,
  };
  if (parsed.data.label !== undefined) args.p_label = parsed.data.label;

  const { data, error } = await client.rpc("create_invitation", args);
  if (error) fail(error, { "54000": "too_many_invites" });
  const row = data?.[0];
  if (!row) throw new DbError("unknown");
  return { id: row.invitation_id, token: row.token, expiresAt: row.expires_at };
}

export async function revokeInvitation(
  client: AgriFleetClient,
  invitationId: string,
): Promise<void> {
  const { error } = await client.rpc("revoke_invitation", { p_invitation_id: invitationId });
  if (error) fail(error);
}

/** What the invite is for. null when the token doesn't exist (nothing else is revealed). */
export async function previewInvitation(
  client: AgriFleetClient,
  token: string,
): Promise<InvitationPreview | null> {
  const { data, error } = await client.rpc("invitation_preview", { p_token: token });
  if (error) fail(error);
  const row = data?.[0];
  if (!row || !isOrgRole(row.role)) return null;
  const status: InvitationStatus = (["valid", "used", "expired", "revoked"] as const).includes(
    row.status as InvitationStatus,
  )
    ? (row.status as InvitationStatus)
    : "expired";
  return { organizationName: row.organization_name, role: row.role, status };
}

export async function acceptInvitation(
  client: AgriFleetClient,
  token: string,
): Promise<{ organizationId: string; slug: string; role: OrgRole }> {
  const { data, error } = await client.rpc("accept_invitation", { p_token: token });
  if (error) fail(error, { "23505": "already_member" });
  const row = data?.[0];
  if (!row || !isOrgRole(row.role)) throw new DbError("unknown");
  return { organizationId: row.organization_id, slug: row.slug, role: row.role };
}

export async function changeMemberRole(
  client: AgriFleetClient,
  memberId: string,
  role: OrgRole,
): Promise<void> {
  const { error } = await client.rpc("change_member_role", { p_member_id: memberId, p_role: role });
  if (error) fail(error);
}

export async function setMemberStatus(
  client: AgriFleetClient,
  memberId: string,
  status: "active" | "suspended",
): Promise<void> {
  const { error } = await client.rpc("set_member_status", {
    p_member_id: memberId,
    p_status: status,
  });
  if (error) fail(error);
}

export async function removeMember(client: AgriFleetClient, memberId: string): Promise<void> {
  const { error } = await client.rpc("remove_member", { p_member_id: memberId });
  if (error) fail(error);
}
