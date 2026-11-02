# Architecture

Status: accepted for Milestone 1. Changes go through a short ADR in `docs/adr/`.

## Workspaces

| Path                  | Role                                                                                                      | Depends on                              |
| --------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `apps/web`            | Next.js App Router dashboard, `@supabase/ssr`, Tailwind                                                   | domain, validation, db, i18n, ui-tokens |
| `apps/mobile`         | Expo Router app; session stored in SecureStore                                                            | domain, validation, db, i18n, ui-tokens |
| `packages/domain`     | Pure business logic: roles, permission matrix, navigation config, money, units, IST dates. No UI, no I/O. | —                                       |
| `packages/validation` | Zod schemas shared by forms and server code                                                               | domain                                  |
| `packages/db`         | Generated Supabase types, typed client factories, env validation                                          | —                                       |
| `packages/i18n`       | `en` / `hi` message catalogs                                                                              | —                                       |
| `packages/ui-tokens`  | Colors, spacing, type scale                                                                               | —                                       |
| `packages/config`     | tsconfig, ESLint, Vitest presets                                                                          | —                                       |
| `supabase/`           | Migrations (`supabase/migrations`) and database tests                                                     | —                                       |

Business logic lives in `packages/domain` and database functions, never in UI components.

## Tenancy and security

- **Membership is the only source of access.** `organization_members(organization_id, user_id, role, status)`.
- **Helper functions:** `private.is_member(org uuid)` and `private.has_role(org uuid, roles text[])`.
  Both are `SECURITY DEFINER`, `STABLE`, with `search_path` pinned, in a schema not exposed by the API.
- **RLS on every org-owned table**, written against those helpers. A client-supplied
  `organization_id` only filters; it never grants access.
- **No direct client writes** to `organizations` or `organization_members`. Changes go through RPCs
  (`create_organization`, later invite / change-role / remove), each writing `audit_logs`.
- **`audit_logs` is append-only**: no update or delete policies; inserts only via definer functions or triggers.
- **Super Admin** is a row in `platform_admins`, not an organization role.
- **The service-role key never appears in `apps/*` or shared packages.** Enforced by a lint rule
  in `@agrifleet/config` and covered by its tests.
- **Role-based navigation is presentation only.** The permission matrix in `packages/domain`
  decides what is shown; RLS and server checks decide what is allowed.

### Core tables (migration `20261031160000_core_tenancy`)

| Table                  | Who can read                                                 | Who can write from a client                                                    |
| ---------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `profiles`             | Yourself; owner/admin/fleet manager of an org you belong to  | Your own `full_name`, `phone`, `preferred_locale`                              |
| `organizations`        | Active members                                               | Owner/admin: `name`, `state_code`, `district`, `default_locale` only           |
| `organization_members` | Your own rows; owner/admin/fleet manager see the full roster | Nobody (RPCs only)                                                             |
| `platform_admins`      | Only your own row                                            | Nobody (SQL by project owner)                                                  |
| `audit_logs`           | Owner/admin of that org                                      | Nobody (`private.write_audit` only; update/delete/truncate blocked by trigger) |

Other guarantees enforced in the database:

- Every org keeps at least one active owner. Demoting, suspending or removing the last
  owner fails, and so does deleting the auth user who is the sole owner.
- A membership can't be moved to another org or user.
- A suspended member loses all access to that org immediately.
- Operators can't see colleagues' profiles (phone numbers).
- `anon` has no privileges on any public table.

### Onboarding RPCs (migration `20261031170000_onboarding_rpcs`)

- `create_organization(p_name, p_slug?, p_state_code?, p_district?, p_default_locale = 'hi')`
  - `SECURITY DEFINER`. Callable by `authenticated` only, never by `anon`.
  - The owner is always `auth.uid()`. There's no parameter for owner, creator or role.
  - In one transaction: validates input, creates the organization, adds the caller as
    `owner`, and writes `organization.created` to `audit_logs` (slug only, no PII).
  - With no slug given, one is generated from the name, with a random suffix on clash.
    Names written only in Devanagari fall back to `org-xxxxxx`. A slug the user chose
    that is already taken is rejected, not silently changed.
  - Each user can create at most 5 organizations (`private.max_orgs_per_creator()`).
    Concurrent calls by the same user are serialised so the limit can't be raced.
  - Errors use stable SQLSTATEs the UI can map to messages: `42501` not signed in,
    `22023` invalid input, `23505` slug taken, `54000` limit reached.
- `my_memberships()`: the caller's active organizations with role, name, slug and locale,
  for the organization switcher. It's `SECURITY INVOKER`, so RLS still applies.

### Team (migration `20261102000000_team_invitations`)

- **Invites are one-time links.** The token is 64 random hex characters, and only its SHA-256
  hash is stored. A link expires after 7 days. Owners/admins share it themselves, for example on
  WhatsApp, so no SMS provider is needed.
- **Joining:** `accept_invitation` locks the invite row, rejects a link that is used, revoked or
  expired, and refuses anyone who is already a member.
- **Managing members:** `change_member_role`, `set_member_status` and `remove_member` go through
  `private.managed_member()`:
  - the caller must be able to manage both the member's current role and the new role
    (owner → any role; admin → staff roles only);
  - nobody can change their own membership;
  - members of other organizations look exactly like "not found".
- **Audit:** every invite, join, role change, suspension and removal is written to the audit
  log. Labels, names and phone numbers never go into it.
- **`list_members` is `SECURITY INVOKER`.** Managers see the full roster with phone numbers;
  everyone else sees only themselves.

### Machines (migration `20261102020000_machines`)

- **Types and units are rows, not enums.** `machine_categories` and `billing_units` are per
  organization. Built-in rows carry a `code` (baler, rake, tractor, combine, rotavator, jcb, other;
  acre, hour, bale, trip, day, tonne) that the UI translates; custom rows carry the owner's own
  `name` (e.g. "Killa", "Super seeder"). Every new organization gets the built-ins via a trigger.
  No rates are seeded: the owner enters them.
- **Nothing is deleted.** Machines are retired (`status = 'retired'`); types and units are hidden
  (`active = false`) and stay on old records.
- **Same-org guarantee.** `machines` uses composite foreign keys `(category_id, organization_id)`
  and `(default_unit_id, organization_id)`, so a leaked id from another business can't be used.
- **Money:** `default_rate_paise bigint` (₹10,00,000 max per unit); a rate requires a unit.
  It's only a default: jobs (Milestone 4) will store their own rate.
- **Access:** every member can view; owner, admin and fleet manager can add/edit (RLS
  `has_role`). Column grants exclude `organization_id` on update and `created_by` entirely.
- **Audit:** `machine.created`, `machine.status_changed`, `machine.rate_changed`,
  `machine.updated`. No names or registration numbers in metadata.
- Web: `/o/<slug>/machines` (list, filters, retired toggle), `/new`, `/<id>`, `/<id>/edit`,
  `/catalog`. Mobile: read-only machines tab with pull-to-refresh.

### Customers and jobs (migration `20261102030000_customers_jobs`)

- **Customers** (name, +91 mobile, village, notes) are visible to owner, admin, fleet manager and
  accountant. Operators never get the customer list or its phone numbers. One phone number per
  customer per business. Customers are deactivated, never deleted.
- **Jobs**: one machine, one unit (acre/hour/bale/... or a custom one), `quantity numeric(12,3)`,
  `rate_paise`, and `amount_paise` **generated by the database** as `round(quantity × rate)`, so
  no client can send an amount. Status: booked → in progress → done, or cancelled. `work_date` is
  the IST date; `started_at`/`completed_at` are set by the server.
- **Farmer snapshot**: every job carries `farmer_name/phone/village`. Managers link a customer
  and the trigger copies the details; operators in the field just type them.
- **Defaults**: an omitted unit becomes the machine's unit; an omitted rate becomes the machine's
  rate when the unit matches.
- **Operator rules** (RLS + `private.prepare_job` trigger): see jobs assigned to or created by
  them; log work only for themselves; never set a rate or link a customer; move their own open
  job forward (start/done + quantity, bales, notes); can't cancel, reassign or edit a finished
  job. Accountants read everything; managers change anything. Nothing is deleted.
- **Removing an operator** keeps their jobs (`on delete set null (operator_id)`).
- **Audit**: `job.created` (with an `offline` flag), `job.status_changed`, `job.amount_changed`,
  `job.updated`, `customer.*`. Never names, phones or villages.
- **Offline entry (mobile)**: the phone makes the job's UUID and stores the entry in an
  encrypted outbox (SecureStore, one per signed-in user). Sync runs on save, on app foreground,
  every minute, and by pull-to-refresh. Re-sending an entry hits the primary key and
  `createJob` returns the existing row, so retries never duplicate. Rejected entries stay on the
  phone with the reason until the person removes them. Machines and units are cached on the
  phone so the form works with no signal.
- Web: `/customers` (search, detail with job history and work total, add/edit/deactivate),
  `/jobs` (status tabs, machine filter, totals), `/jobs/new` (managers book; operators log work),
  `/jobs/<id>` (start, finish with quantity, cancel, reopen), `/jobs/<id>/edit`. Money is shown to
  managers and finance roles only. Dashboard shows today's jobs, open jobs and this month's work.

### Diesel, maintenance and expenses (migration `20261102040000_fuel_maintenance_expenses`)

- **Diesel** (`fuel_logs`): machine, litres `numeric(10,2)`, optional ₹ (own tank = empty),
  hour-meter/odometer reading, pump. Owner/admin/fleet manager/accountant read all; operators
  read and add only their own fill-ups. Entries are never edited, only voided.
- **Maintenance** (`maintenance_records`): breakdown / service / repair, open → fixed, cost,
  workshop. Operators can only report a breakdown (no cost, not fixed) and see their own
  reports; managers do the rest. A trigger keeps the machine's status in step: an open
  breakdown or repair puts it "in repair", fixing the last one puts it back to "working".
- **Expenses**: per-org expense heads (10 built-ins + custom, hideable), amount, optional
  machine, paid to, payment mode (cash/UPI/bank/udhaar). Owner, admin and accountant only.
- **Void, don't delete**: a wrong entry gets `voided_at` (one-way; voided rows are frozen),
  stays visible on request and is left out of every total.
- **Profit**: work done (done jobs) − diesel − repairs − expenses, per machine (machine page)
  and per business (dashboard), this month. Rows a role can't see are left out, and profit only
  shows to roles that see every cost (owner, admin).
- **Audit**: `fuel_log.*`, `maintenance.*`, `expense.*` with amounts only, no free text.
- **Offline (mobile)**: diesel and breakdowns use the same encrypted outbox as jobs (entry
  `kind`), with phone-made ids and idempotent sync.
- Web: `/fuel`, `/maintenance` (open/fixed tabs, detail, update), `/finance` (expenses, heads at
  `/finance/categories`). Lists filter by this month / last month / all and by machine.

### Payments, dues and reports (migration `20261102060000_payments_receivables`)

- **Payments**: money received from a customer (cash/UPI/bank, reference), optionally against
  one job; a job's customer is filled in automatically and a mismatch is refused. Finance roles
  (owner, admin, accountant) only. Voided, never deleted.
- **Dues (udhaar)**: `receivables(org)` (SECURITY INVOKER, finance roles only) = done-job
  amounts − payments, per customer, plus done jobs with no customer as their own lines. A
  payment against a job counts for the job's current customer. Negative = paid in advance.
- **WhatsApp reminder**: a `wa.me` link with the amount prefilled. Nothing is sent automatically
  and no paid messaging service is used; the owner reviews and sends from their own WhatsApp.
- **Reports** (`/reports`): per machine (jobs, work by unit, diesel litres; money columns and
  profit for finance roles, repairs only where visible) and per operator (managers), for this
  month / last month / all.
- **CSV downloads** (`/reports/export?type=jobs|fuel|maintenance|expenses|payments|dues`):
  checked like the pages (membership + permission + RLS), UTF-8 with BOM for Excel, formula
  cells neutralised, phone numbers left out, `Cache-Control: no-store`.
- Web: `/finance/dues`, `/finance/payments` (+ `/new?customer=` or `?job=`), customer account
  (work, paid, due, reminder, payments), job payments, dashboard udhaar card.

## Data conventions

- UUID primary keys. Clients may generate them so offline entries can sync idempotently.
- `created_at`, `updated_at` (`timestamptz`), maintained by a shared trigger.
- Every org-owned table has `organization_id uuid not null` with a foreign key and an index.
- Money is stored as `bigint` paise and formatted as INR at the edge.
- Quantities are stored as `numeric(12,3)` with a unit code (acre, hour, litre, bale, ...).
- Machine categories and billing units are org-configurable tables, not enums.
- Timestamps are stored in UTC and displayed in Asia/Kolkata, using Indian date format.

### Rules for every new tenant table (enforced by tests)

`supabase/tests/database/003_tenant_isolation.test.sql` checks every table in `public` that has
an `organization_id` column, including tables added by future modules. CI fails unless the
table has:

1. RLS enabled.
2. A `SELECT` policy built on `private.is_member(...)` or `private.has_role(...)`.
3. A foreign key from `organization_id` to `organizations`.
4. An index with `organization_id` as the leading column.
5. `organization_id NOT NULL`. Only `audit_logs` may be null, for platform events.

Across the whole `public` schema, the same file also fails CI if there is:

- a policy with `USING (true)` or `WITH CHECK (true)`
- a policy that names `anon`, or that applies to `PUBLIC`
- a function `anon` can execute
- a table-wide `UPDATE` grant on `organization_members`, `audit_logs` or `platform_admins`

A probe migration with a deliberately careless `machines`/`jobs` table set off all of these checks.

## Data access (`packages/db`)

- `database.types.ts` is generated from the migrations by `pnpm db:types`. Never edit it by hand;
  regenerate it after every migration.
- `parsePublicSupabaseEnv()` validates the URL and key at app start.
- `createAgriFleetClient()` builds a typed supabase-js client for mobile and tests. The web app will
  use `@supabase/ssr` with the same `Database` type.
- `createOrganization()` and `listMyMemberships()` wrap the RPCs. `createOrganization()` validates
  input with the shared Zod schema from `@agrifleet/validation`, so obviously bad input never
  makes a network call. Both convert database rows into camelCase domain types.
- Errors become `DbError` with a small set of codes (`invalid_input`, `forbidden`,
  `session_expired`, `slug_taken`, `org_limit_reached`, `network`, `unknown`) plus an i18n key.
  Raw database messages, which can contain user input, are never shown or logged.
- UI components call these functions (through TanStack Query hooks). They never call
  `supabase.rpc`/`from` directly.

## Authentication

Milestone 1 uses Supabase email + password. Phone OTP comes later, once an SMS provider
and a DLT-registered template are chosen. That is a paid service and needs owner approval.

## Web app (`apps/web`)

- **Next.js 16 App Router.** Session refresh runs in `src/proxy.ts`. Next 16 renamed
  `middleware.ts` to `proxy.ts`.
- **`@supabase/ssr` cookies.** The proxy forwards the library's no-store cache headers, so a CDN
  never caches one user's session for another.
- **Fast path:** with no auth cookie, the proxy makes no network call.
- **Auth outage:** if the auth server can't be reached, the request passes through instead of
  bouncing signed-in users to `/login`.
- **The proxy is not the security boundary.** Every page and server action verifies the user
  again with `getClaims()`, and RLS decides what data comes back.
- **Server actions** (`src/app/actions/auth.ts`) re-validate every input with the shared Zod
  schemas. They return i18n keys and log only error codes, never the email, password or the
  raw message.
- **Safe redirects:** `?next=` values pass through `safeNextPath()`, which allows only same-site
  relative paths.
- **No account enumeration:** when email confirmation is on, sign-up looks the same whether or
  not the email already exists.
- **Language:** a cookie (`af_locale`) holds the choice, falling back to the browser's
  `Accept-Language` and then Hindi. Signed-in users' choice is also saved to their profile.
- **Low bandwidth:** system fonts with Devanagari fallbacks, so no web-font download.
- **Security headers:** X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS.
  A nonce-based CSP is deferred until third-party scripts (payments, monitoring) are known.

## Mobile app (`apps/mobile`)

- **Stack:** Expo SDK 58 with Expo Router. Library versions come from Expo's
  `bundledNativeModules.json`, so they match the SDK.
- **Session storage:** the session lives in the device keychain/keystore through a chunked
  SecureStore adapter, because sessions exceed SecureStore's per-value limit. Tokens refresh only
  while the app is in the foreground.
- **Shared rules:** the same Zod schemas, error codes, i18n catalogs and permission matrix as the
  web app.
- **Bottom tabs:** every possible tab screen is declared, and `planTabs(role)` hides the ones the
  role can't see. Deep links to module screens check access again with `canAccessPath`.
- **Data:** TanStack Query caches memberships per user and clears the cache on sign-out.
- **Offline job entry** is not in Milestone 1. It arrives with the Jobs module, using
  client-generated UUIDs for idempotent sync, as planned in "Data conventions".

## Testing

- Unit tests for `packages/*` run in Vitest with `TZ=Asia/Kolkata` pinned.
- Database tests are pgTAP files in `supabase/tests/database/`. They cover cross-tenant reads
  and writes, spoofed `organization_id`, role self-escalation and grants.
  - With Docker: `pnpm db:start`, then `pnpm db:test`.
  - Without Docker (CI): `pnpm db:test:plain`, against any Postgres 15+ that has pgTAP. It loads
    `scripts/db/supabase-shim.sql`, a stand-in for Supabase's `auth` schema and API roles,
    into a throwaway database. The shim is never applied to a real project.
- Playwright end-to-end tests run for web against a local Supabase stack.

## Deferred decisions (need approval)

- SMS / OTP provider
- Error tracking provider. Until then, a structured logger with PII redaction is used.
- Payment gateway
- Hosting for web; EAS for mobile builds
