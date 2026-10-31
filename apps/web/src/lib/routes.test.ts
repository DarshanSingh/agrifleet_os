import { describe, expect, it } from "vitest";
import { isAuthPage, isPublicPath, loginUrlFor, safeNextPath } from "./routes";

describe("safeNextPath (open-redirect protection)", () => {
  it.each([
    ["/o/maan-balers/dashboard", "/o/maan-balers/dashboard"],
    ["/jobs?status=open#top", "/jobs?status=open#top"],
    ["/", "/"],
  ])("keeps same-site path %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["https://evil.example/steal"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["evil.example"],
    ["/\u0000x"],
    ["/ok\nSet-Cookie: x=y"],
    [`/${"a".repeat(600)}`],
    ["/login"],
    ["/signup"],
  ])("falls back to home for %j", (input) => {
    expect(safeNextPath(input)).toBe("/");
  });
});

describe("public paths", () => {
  it.each(["/login", "/signup", "/auth/callback", "/auth"])("%s is public", (p) => {
    expect(isPublicPath(p)).toBe(true);
  });

  it.each(["/", "/o/x/dashboard", "/loginx", "/signup/extra", "/authors"])(
    "%s is protected",
    (p) => {
      expect(isPublicPath(p)).toBe(false);
    },
  );

  it("knows the auth pages", () => {
    expect(isAuthPage("/login")).toBe(true);
    expect(isAuthPage("/auth/callback")).toBe(false);
  });
});

describe("loginUrlFor", () => {
  it("remembers where the user was going", () => {
    expect(loginUrlFor("/o/maan/jobs", "?page=2")).toBe(
      "/login?next=%2Fo%2Fmaan%2Fjobs%3Fpage%3D2",
    );
  });

  it("omits next for the home page", () => {
    expect(loginUrlFor("/", "")).toBe("/login");
  });
});

describe("org paths", () => {
  it("builds and parses org paths", async () => {
    const { orgPath, orgSlugFromPath } = await import("./routes");
    expect(orgPath("maan-balers")).toBe("/o/maan-balers/dashboard");
    expect(orgSlugFromPath("/o/maan-balers/dashboard")).toBe("maan-balers");
    expect(orgSlugFromPath("/o/maan-balers")).toBe("maan-balers");
    expect(orgSlugFromPath("/o/Bad_Slug/x")).toBeNull();
    expect(orgSlugFromPath("/onboarding")).toBeNull();
  });
});
