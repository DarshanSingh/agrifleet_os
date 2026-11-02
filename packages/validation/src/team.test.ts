import { describe, expect, it } from "vitest";
import { INVITE_TOKEN_PATTERN, inviteSchema } from "./team";

describe("inviteSchema", () => {
  it("accepts a role with an optional, cleaned label", () => {
    expect(inviteSchema.parse({ role: "operator", label: "  Ramesh   baler " })).toEqual({
      role: "operator",
      label: "Ramesh baler",
    });
    expect(inviteSchema.parse({ role: "accountant", label: "" })).toEqual({ role: "accountant" });
  });

  it("rejects unknown roles and long labels", () => {
    expect(inviteSchema.safeParse({ role: "super_admin" }).error?.issues[0]?.message).toBe(
      "validation.team.role.invalid",
    );
    expect(
      inviteSchema.safeParse({ role: "operator", label: "x".repeat(81) }).error?.issues[0]?.message,
    ).toBe("validation.team.label.tooLong");
  });

  it("recognises token shape", () => {
    expect(INVITE_TOKEN_PATTERN.test("a".repeat(64))).toBe(true);
    expect(INVITE_TOKEN_PATTERN.test("A".repeat(64))).toBe(false);
    expect(INVITE_TOKEN_PATTERN.test("a".repeat(63))).toBe(false);
  });
});
