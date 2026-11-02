import { listCatalog, listMachines } from "@agrifleet/db";
import { hasPermission } from "@agrifleet/domain";
import { colors } from "@agrifleet/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Alert, Button, Loading, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { getSupabase } from "@/lib/supabase";
import { MachineList } from "./machine-list";

/**
 * Read-only machines list. Adding and editing happen on the web for now;
 * the database (RLS) is what stops operators from changing anything.
 */
export function MachinesScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;

  const q = useQuery({
    queryKey: ["machines", orgId],
    enabled: Boolean(orgId),
    queryFn: async () => {
      const [machines, catalog] = await Promise.all([
        listMachines(getSupabase(), orgId ?? ""),
        listCatalog(getSupabase(), orgId ?? ""),
      ]);
      return { machines, catalog };
    },
    staleTime: 30_000,
  });

  if (!membership) return null;

  return (
    <ScrollView
      contentContainerStyle={s.page}
      refreshControl={
        <RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />
      }
    >
      <Title>{t("machines.title")}</Title>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <View style={{ gap: 12 }}>
          <Alert>{t("errors.unknown")}</Alert>
          <Button variant="secondary" label={t("common.retry")} onPress={() => void q.refetch()} />
        </View>
      ) : (
        <MachineList
          machines={q.data.machines}
          catalog={q.data.catalog}
          canManage={hasPermission(membership.role, "machines:manage")}
          t={t}
          locale={locale}
        />
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
});
