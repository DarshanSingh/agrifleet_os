// Shared Vitest defaults. Packages call defineConfig(mergeConfig(base, {...})).
/** @type {import("vitest/config").ViteUserConfig} */
const base = {
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    environment: "node",
    // Business rules depend on IST; pin it so tests never pass by timezone luck.
    env: { TZ: "Asia/Kolkata" },
    restoreMocks: true,
    passWithNoTests: false,
  },
};

export default base;
