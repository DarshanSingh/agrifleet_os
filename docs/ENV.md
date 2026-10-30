# Environment variables

No environment variables are required yet. This file is filled in at Milestone 1, task 6,
when the Supabase clients are added.

Rules:

- Real values go in `.env.local` (git-ignored). Only `.env.example` files with empty values are committed.
- The Supabase **service-role key is never used** by `apps/web` or `apps/mobile`. Privileged
  work runs in database functions or Edge Functions, where the key comes from Supabase's own secrets.
- Only the project URL and the publishable (anon) key are exposed to browsers and phones.
  They are safe to expose only because RLS is enforced on every table.
