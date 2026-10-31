import { listMyMemberships, type Membership } from "@agrifleet/db";
import { DEFAULT_LOCALE, isLocale, translator, type Locale, type Translate } from "@agrifleet/i18n";
import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getSupabase } from "./supabase";

const LOCALE_KEY = "af_locale";
const ORG_KEY = "af_org";

interface AppState {
  ready: boolean;
  session: Session | null;
  locale: Locale;
  t: Translate;
  setLocale: (l: Locale) => void;
  lastOrg: string | null;
  rememberOrg: (slug: string) => void;
}

const Ctx = createContext<AppState | null>(null);

/** Session, language and last-opened business for the whole app. */
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const [lastOrg, setLastOrg] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = getSupabase();
    let alive = true;
    void (async () => {
      const [{ data }, savedLocale, savedOrg] = await Promise.all([
        supabase.auth.getSession(),
        SecureStore.getItemAsync(LOCALE_KEY).catch(() => null),
        SecureStore.getItemAsync(ORG_KEY).catch(() => null),
      ]);
      if (!alive) return;
      setSession(data.session);
      if (isLocale(savedLocale)) setLocaleState(savedLocale);
      setLastOrg(savedOrg);
      setReady(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) queryClient.clear(); // never show the previous user's data
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [queryClient]);

  const setLocale = useCallback(
    (l: Locale) => {
      setLocaleState(l);
      void SecureStore.setItemAsync(LOCALE_KEY, l).catch(() => undefined);
      const uid = session?.user.id;
      if (uid) {
        void getSupabase().from("profiles").update({ preferred_locale: l }).eq("id", uid);
      }
    },
    [session],
  );

  const rememberOrg = useCallback((slug: string) => {
    setLastOrg(slug);
    void SecureStore.setItemAsync(ORG_KEY, slug).catch(() => undefined);
  }, []);

  const value = useMemo<AppState>(
    () => ({ ready, session, locale, t: translator(locale), setLocale, lastOrg, rememberOrg }),
    [ready, session, locale, setLocale, lastOrg, rememberOrg],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppState must be used inside AppStateProvider");
  return v;
}

/** The signed-in user's businesses (cached per user; cleared on sign-out). */
export function useMemberships(): UseQueryResult<readonly Membership[]> {
  const { session } = useAppState();
  return useQuery({
    queryKey: ["memberships", session?.user.id],
    queryFn: () => listMyMemberships(getSupabase()),
    enabled: Boolean(session),
    staleTime: 60_000,
  });
}
