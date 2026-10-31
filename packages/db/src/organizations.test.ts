import { describe, expect, it, vi } from "vitest";
import type { AgriFleetClient } from "./client";
import { DbError } from "./errors";
import { createOrganization, listMyMemberships } from "./organizations";

/** Minimal stand-in for the Supabase client: only rpc() is used. */
function fakeClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as unknown as AgriFleetClient, rpc };
}

const ORG_ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Maan Balers",
  slug: "maan-balers",
  state_code: "HR",
  district: "Jind",
  default_locale: "hi",
  status: "active",
  currency: "INR",
  timezone: "Asia/Kolkata",
  created_by: "22222222-2222-4222-8222-222222222222",
  created_at: "2026-10-31T10:00:00+00:00",
  updated_at: "2026-10-31T10:00:00+00:00",
};

describe("createOrganization", () => {
  it("sends cleaned arguments and maps the row", async () => {
    const { client, rpc } = fakeClient({ data: ORG_ROW, error: null });
    const org = await createOrganization(client, {
      name: "  Maan  Balers ",
      stateCode: "hr",
      district: " Jind ",
      slug: "",
    });

    expect(rpc).toHaveBeenCalledWith("create_organization", {
      p_name: "Maan Balers",
      p_default_locale: "hi",
      p_state_code: "HR",
      p_district: "Jind",
    });
    expect(org).toEqual({
      id: ORG_ROW.id,
      name: "Maan Balers",
      slug: "maan-balers",
      stateCode: "HR",
      district: "Jind",
      defaultLocale: "hi",
      status: "active",
      createdAt: ORG_ROW.created_at,
    });
  });

  it("rejects invalid input before any network call", async () => {
    const { client, rpc } = fakeClient({ data: null, error: null });
    await expect(
      createOrganization(client, { name: "A", stateCode: "Haryana" }),
    ).rejects.toMatchObject({
      code: "invalid_input",
      fieldErrors: {
        name: "validation.org.name.tooShort",
        stateCode: "validation.org.stateCode.invalid",
      },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("never sends owner, creator or role even if a caller adds them", async () => {
    const { client, rpc } = fakeClient({ data: ORG_ROW, error: null });
    await createOrganization(client, {
      name: "Maan Balers",
      ...({ ownerId: "x", role: "owner", createdBy: "x" } as object),
    });
    expect(Object.keys(rpc.mock.calls[0]![1] as object).sort()).toEqual([
      "p_default_locale",
      "p_name",
    ]);
  });

  it.each([
    ["23505", "slug_taken"],
    ["54000", "org_limit_reached"],
    ["42501", "forbidden"],
  ] as const)("maps database error %s to %s", async (code, expected) => {
    const { client } = fakeClient({ data: null, error: { code, message: "db says no" } });
    const err = await createOrganization(client, { name: "Maan Balers" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DbError);
    expect((err as DbError).code).toBe(expected);
  });
});

describe("listMyMemberships", () => {
  it("maps rows to camelCase memberships", async () => {
    const { client, rpc } = fakeClient({
      data: [
        {
          organization_id: ORG_ROW.id,
          organization_name: "Maan Balers",
          slug: "maan-balers",
          role: "owner",
          organization_status: "active",
          default_locale: "hi",
          joined_at: "2026-10-31T10:00:00+00:00",
        },
      ],
      error: null,
    });
    expect(await listMyMemberships(client)).toEqual([
      {
        organizationId: ORG_ROW.id,
        organizationName: "Maan Balers",
        slug: "maan-balers",
        role: "owner",
        organizationStatus: "active",
        defaultLocale: "hi",
        joinedAt: "2026-10-31T10:00:00+00:00",
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("my_memberships");
  });

  it("drops rows with a role the app doesn't know instead of guessing", async () => {
    const { client } = fakeClient({
      data: [
        {
          organization_id: "x",
          organization_name: "X",
          slug: "x-co",
          role: "super_admin",
          organization_status: "active",
          default_locale: "en",
          joined_at: "2026-10-31T10:00:00+00:00",
        },
      ],
      error: null,
    });
    expect(await listMyMemberships(client)).toEqual([]);
  });

  it("returns an empty list when there is no data", async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await listMyMemberships(client)).toEqual([]);
  });

  it("throws a mapped error", async () => {
    const { client } = fakeClient({
      data: null,
      error: { code: "PGRST301", message: "JWT expired" },
    });
    await expect(listMyMemberships(client)).rejects.toMatchObject({ code: "session_expired" });
  });
});
