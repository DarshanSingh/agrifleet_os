# Milestone 1 — Auth, onboarding, dashboard shell, role-based navigation, DB connectivity

Each task ends with a green `pnpm check`.

- [x] 1. Monorepo scaffold: pnpm, Turborepo, strict TypeScript, ESLint guardrails, Prettier, Vitest
- [x] 2. `packages/domain`: roles, permission matrix, navigation config, plus tests
- [x] 3. Migration `0001` (`20261031160000_core_tenancy.sql`): helper functions, profiles, organizations, organization_members, platform_admins, audit_logs, updated_at trigger, RLS, 54 pgTAP tests
- [x] 4. Migration `0002` (`20261031170000_onboarding_rpcs.sql`): `create_organization` and `my_memberships` RPCs, with audit entries, 37 pgTAP tests
- [x] 5. Tenant-isolation tests (`003_tenant_isolation.test.sql`, 46 checks): cross-org read/write, spoofed `organization_id`, role self-escalation, audit tampering, dual-membership leakage, plus structural guards for all future tenant tables
- [x] 6. `packages/db` + `packages/validation`: generated types (`pnpm db:types`), env validation that rejects secret keys, typed `createOrganization`/`listMyMemberships`, error-code mapping, 49 unit tests, live-API integration test (`pnpm db:test:integration`); `docs/ENV.md`
- [x] 7. Web auth (`apps/web`, Next.js 16): sign up, sign in, sign out, session proxy with open-redirect protection, en/hi (`packages/i18n`), design tokens with WCAG checks (`packages/ui-tokens`), security headers, 57 web + 76 package unit tests
- [x] 8. Web onboarding: create-business form (RHF + Zod → `create_organization`), business switcher, last-business memory; migration 0003 fixes slug truncation
- [x] 9. Web dashboard shell (`/o/[slug]`): role-based sidebar and bottom nav from `packages/domain`, server-side access checks on every module URL, loading/empty/error states, INR and IST formatting
- [x] 10. Mobile (`apps/mobile`, Expo SDK 58): sign in/up, onboarding, role-based tabs, session in the keychain, 11 Jest tests; Metro web export verified (device/simulator run pending on the owner's Mac)
- [x] 11. Playwright E2E (`apps/web/e2e`, `pnpm e2e`): smoke, full desktop flow, roles, isolation, phone layout; GitHub Actions CI runs everything against a real local Supabase
- [ ] 12. Milestone gate: lint, typecheck, all tests, README update

Staff invites and role management are deferred to Module 2 (Organization and membership).
