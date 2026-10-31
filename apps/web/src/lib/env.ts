import { parsePublicSupabaseEnv, type PublicSupabaseEnv } from "@agrifleet/db";

let cached: PublicSupabaseEnv | undefined;

/**
 * Public Supabase settings, validated once per process. Throws with a clear
 * message (never the key) if a value is missing, insecure or a secret key.
 * The variables must be referenced by their literal names so Next.js can inline them.
 */
export function getSupabaseEnv(): PublicSupabaseEnv {
  cached ??= parsePublicSupabaseEnv(
    {
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
    "apps/web .env.local",
  );
  return cached;
}
