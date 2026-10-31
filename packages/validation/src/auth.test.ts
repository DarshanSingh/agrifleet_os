import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema } from "./auth";

const firstError = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? null : r.error?.issues[0]?.message;

describe("signInSchema", () => {
  it("normalises the email", () => {
    const r = signInSchema.safeParse({ email: "  Owner@Example.COM ", password: "x" });
    expect(r.success && r.data.email).toBe("owner@example.com");
  });

  it.each([
    [{ email: "", password: "x" }, "validation.auth.email.required"],
    [{ email: "not-an-email", password: "x" }, "validation.auth.email.invalid"],
    [{ email: "a@b.co", password: "" }, "validation.auth.password.required"],
  ])("rejects %j", (input, key) => {
    expect(firstError(signInSchema.safeParse(input))).toBe(key);
  });

  it("does not apply sign-up strength rules to sign-in (old passwords still work)", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(true);
  });
});

describe("signUpSchema", () => {
  const valid = { fullName: "  Darshan   Maan ", email: "DS@Example.com", password: "kheti2026" };

  it("cleans the name and email and defaults the language to Hindi", () => {
    const r = signUpSchema.safeParse(valid);
    expect(r.success && r.data).toEqual({
      fullName: "Darshan Maan",
      email: "ds@example.com",
      password: "kheti2026",
      preferredLocale: "hi",
    });
  });

  it("accepts a Devanagari name", () => {
    expect(signUpSchema.safeParse({ ...valid, fullName: "दर्शन मान" }).success).toBe(true);
  });

  it.each([
    [{ password: "abc12" }, "validation.auth.password.tooShort"],
    [{ password: "onlyletters" }, "validation.auth.password.weak"],
    [{ password: "12345678" }, "validation.auth.password.weak"],
    [{ password: `a1${"x".repeat(71)}` }, "validation.auth.password.tooLong"],
    [{ fullName: "D" }, "validation.auth.fullName.tooShort"],
    [{ fullName: "x".repeat(121) }, "validation.auth.fullName.tooLong"],
    [{ preferredLocale: "pa" }, "validation.org.locale.invalid"],
  ])("rejects %j", (override, key) => {
    expect(firstError(signUpSchema.safeParse({ ...valid, ...override }))).toBe(key);
  });
});
