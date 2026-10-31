# AgriFleet OS

**Manage Machines. Track Work. Grow Profit.**

Multi-tenant B2B SaaS for agricultural machinery owners and fleet businesses in India
(Haryana and Punjab first). Web, Android and iOS, in Hindi and English.

## Requirements

- Node.js 22.12+ (`.nvmrc`)
- pnpm 10.28 (`corepack enable` picks it up from `packageManager`)
- Docker, for the local Supabase stack (`pnpm db:start`, `pnpm db:test`)
- Without Docker: PostgreSQL 15+ with pgTAP, for `pnpm db:test:plain`

Local Supabase uses ports 55320–55329 (API 55321, DB 55322, Studio 55323, mail 55324),
shifted from the CLI defaults (543xx) to avoid clashes with other local projects.

## Commands

| Command          | What it does                                                       |
| ---------------- | ------------------------------------------------------------------ |
| `pnpm install`   | Install all workspace dependencies                                 |
| `pnpm lint`      | ESLint across every workspace                                      |
| `pnpm typecheck` | `tsc --noEmit` across every workspace                              |
| `pnpm test`      | Vitest across every workspace                                      |
| `pnpm check`     | Prettier check + lint + typecheck + test. Run before every commit. |
| `pnpm format`    | Apply Prettier                                                     |

## Run the web app (local)

```bash
pnpm db:start                          # local Supabase
pnpm web:env                           # writes apps/web/.env.local from the local Supabase
pnpm dev:web                           # http://localhost:3000
```

## Run the mobile app (local)

```bash
pnpm db:start
pnpm mobile:env          # simulator on this Mac; use --lan for a real phone on the same Wi-Fi
pnpm dev:mobile          # opens Expo; press i (iOS simulator) or a (Android), or scan the QR in Expo Go
```

## Tests

| Command                    | What it runs                                                                  | Needs           |
| -------------------------- | ----------------------------------------------------------------------------- | --------------- |
| `pnpm check`               | Format, lint, typecheck, all unit and component tests (web, mobile, packages) | Nothing         |
| `pnpm db:test`             | pgTAP database tests (RLS, tenant isolation, RPCs)                            | `pnpm db:start` |
| `pnpm db:test:integration` | API tests through Supabase Auth and PostgREST                                 | `pnpm db:start` |
| `pnpm e2e`                 | Playwright browser tests (desktop and phone)                                  | `pnpm db:start` |

CI (`.github/workflows/ci.yml`) runs all of these on every push to `main`.

## Layout

```
apps/         web (Next.js 16) and mobile (Expo SDK 58)
packages/     shared code: config, domain, validation, db, i18n, ui-tokens
supabase/     versioned SQL migrations and tenant-isolation tests
docs/         architecture, environment variables, milestone checklist
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ENV.md](docs/ENV.md) and
[docs/CHECKLIST.md](docs/CHECKLIST.md).
