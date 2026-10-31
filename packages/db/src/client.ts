import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";
import type { Database } from "./database.types";
import type { PublicSupabaseEnv } from "./env";

/** A Supabase client typed against our schema. Always uses the publishable key. */
export type AgriFleetClient = SupabaseClient<Database>;

/**
 * Plain supabase-js client (mobile, scripts, tests). The web app uses
 * @supabase/ssr helpers with the same Database type so cookies carry the session.
 */
export function createAgriFleetClient(
  env: PublicSupabaseEnv,
  options?: SupabaseClientOptions<"public">,
): AgriFleetClient {
  return createClient<Database>(env.url, env.publishableKey, options);
}
