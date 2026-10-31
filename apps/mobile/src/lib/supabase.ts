import { createAgriFleetClient, parsePublicSupabaseEnv, type AgriFleetClient } from "@agrifleet/db";
import { AppState, Platform } from "react-native";
import { secureStorage } from "./secure-storage";

let client: AgriFleetClient | undefined;

/**
 * The app's single Supabase client. Publishable key only (validated: a secret
 * key crashes the app at start instead of shipping). Session is kept in the
 * device keychain, not plain storage.
 */
export function getSupabase(): AgriFleetClient {
  if (client) return client;
  const env = parsePublicSupabaseEnv(
    {
      url: process.env.EXPO_PUBLIC_SUPABASE_URL,
      publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
    "apps/mobile .env",
  );
  client = createAgriFleetClient(env, {
    auth: {
      // On web (preview only) the browser's storage is used.
      ...(Platform.OS === "web" ? {} : { storage: secureStorage }),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Refresh tokens only while the app is in the foreground (saves battery and data).
  if (Platform.OS !== "web") {
    AppState.addEventListener("change", (state) => {
      if (state === "active") void client?.auth.startAutoRefresh();
      else void client?.auth.stopAutoRefresh();
    });
  }
  return client;
}
