import { describe, expect, it } from "vitest";
import { createOrganizationSchema, SLUG_PATTERN } from "./organization";

const parse = (input: unknown) => createOrganizationSchema.safeParse(input);
const firstError = (input: unknown) => {
  const r = parse(input);
  return r.success ? null : r.error.issues[0]?.message;
};

describe("createOrganizationSchema", () => {
  it("accepts a minimal valid input and applies defaults", () => {
    expect(parse({ name: "Maan Balers" })).toEqual({
      success: true,
      data: { name: "Maan Balers", defaultLocale: "hi" },
    });
  });

  it("cleans whitespace, uppercases the state and lowercases the slug", () => {
    const r = parse({
      name: "  Maan   Balers ",
      slug: " Maan-Balers ",
      stateCode: " hr ",
      district: "  Jind  ",
      defaultLocale: "en",
    });
    expect(r.success && r.data).toEqual({
      name: "Maan Balers",
      slug: "maan-balers",
      stateCode: "HR",
      district: "Jind",
      defaultLocale: "en",
    });
  });

  it("treats blank optional fields as absent", () => {
    const r = parse({ name: "Maan Balers", slug: " ", stateCode: "", district: "   " });
    expect(r.success && r.data).toEqual({ name: "Maan Balers", defaultLocale: "hi" });
  });

  it("accepts a Devanagari name", () => {
    expect(parse({ name: "मान बेलर्स" }).success).toBe(true);
  });

  it.each([
    [{}, "validation.org.name.required"],
    [{ name: " A " }, "validation.org.name.tooShort"],
    [{ name: "x".repeat(121) }, "validation.org.name.tooLong"],
    [{ name: "Ok Co", slug: "Bad Slug!" }, "validation.org.slug.invalid"],
    [{ name: "Ok Co", slug: "ab" }, "validation.org.slug.invalid"],
    [{ name: "Ok Co", slug: "-lead" }, "validation.org.slug.invalid"],
    [{ name: "Ok Co", stateCode: "Haryana" }, "validation.org.stateCode.invalid"],
    [{ name: "Ok Co", district: "d".repeat(81) }, "validation.org.district.tooLong"],
    [{ name: "Ok Co", defaultLocale: "pa" }, "validation.org.locale.invalid"],
  ])("rejects %j with %s", (input, key) => {
    expect(firstError(input)).toBe(key);
  });

  it("has no field for owner, creator or role", () => {
    const r = parse({ name: "Ok Co", ownerId: "x", role: "owner", createdBy: "x" });
    expect(r.success && Object.keys(r.data).sort()).toEqual(["defaultLocale", "name"]);
  });

  it("uses the same slug rule as the database", () => {
    // Same regex literal as the organizations.slug CHECK constraint.
    expect(SLUG_PATTERN.source).toBe("^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$");
  });
});
