# Environment variables

## Rules

- Apps (web, mobile) hold **only** the Supabase project URL and the **publishable (anon) key**.
  These are safe in a browser or phone only because RLS is enforced on every table.
- The **service-role / secret key is never used by any app or shared package.** Three layers enforce this:
  - an ESLint rule fails the build if code references it;
  - `parsePublicSupabaseEnv()` in `@agrifleet/db` refuses `sb_secret_...` keys and service-role JWTs
    at startup, so a wrongly pasted key crashes immediately instead of shipping;
  - privileged work runs in database functions (or Edge Functions later), which get their own
    secrets from Supabase.
- Real values go in `.env.local` (git-ignored). Only `.env.example` files with empty values are committed.
- Never paste keys into chat, issues, screenshots or logs.

## Variables

| Variable                                   | Used by                         | Value                                                                                       | Secret?               |
| ------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------- | --------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                 | `apps/web` (task 7)             | Project URL, e.g. `https://<ref>.supabase.co`, or `http://127.0.0.1:55321` locally          | No                    |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`     | `apps/web` (task 7)             | Publishable key (`sb_publishable_...`) or legacy anon key                                   | No (public by design) |
| `EXPO_PUBLIC_SUPABASE_URL`                 | `apps/mobile` (task 10)         | Same project URL. On a real phone use your Mac's Wi-Fi IP, e.g. `http://192.168.1.20:55321` | No                    |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`     | `apps/mobile` (task 10)         | Same publishable key                                                                        | No                    |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | `packages/db` integration tests | Filled in automatically from `supabase status` by `pnpm db:test:integration`. Local only.   | No                    |

`http://` is accepted only for local or LAN hosts (localhost, 127.0.0.1, 10.x, 172.16–31.x,
192.168.x). Any other host must use `https://`.

## Local development

Don't copy keys by hand. With `pnpm db:start` running:

- `pnpm web:env` writes `apps/web/.env.local`
- `pnpm mobile:env` writes `apps/mobile/.env` (add `--lan` for a real phone on the same Wi-Fi)

Both copy only the API URL and the publishable/anon key, back up any existing file, and never
read the secret/service-role key.

## Cloud project settings that are NOT in this repo

Set these in the Supabase dashboard when the cloud project is created. Local config
(`supabase/config.toml`) differs on purpose:

| Setting                  | Local                                | Cloud (required)             |
| ------------------------ | ------------------------------------ | ---------------------------- |
| Email confirmation       | Off (so automated tests can sign up) | **On**                       |
| Minimum password length  | 8                                    | 8 or more                    |
| Password requirements    | letters + digits                     | letters + digits or stricter |
| Site URL / redirect URLs | `http://127.0.0.1:3000`              | The real web domain only     |
