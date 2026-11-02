import { listMaintenance } from "@agrifleet/db";
import {
  formatDateIN,
  hasPermission,
  maintenanceKindLabelKey,
  maintenanceStatusLabelKey,
} from "@agrifleet/domain";
import { colors } from "@agrifleet/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Alert, Button, Card, Icon, Loading, Muted, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { getSupabase } from "@/lib/supabase";
import { useOutbox } from "@/lib/use-outbox";
import { OutboxPanel } from "./outbox-panel";

/** Breakdowns (own reports for operators; all records for managers) + "Report breakdown". */
export function MaintenanceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);
  const records = useQuery({
    queryKey: ["maintenance", orgId],
    enabled: Boolean(orgId),
    queryFn: () => listMaintenance(getSupabase(), orgId ?? "", { limit: 50 }),
    staleTime: 30_000,
  });
  if (!membership) return null;
  const isManager = hasPermission(membership.role, "maintenance:view");

  return (
    <ScrollView
      contentContainerStyle={s.page}
      refreshControl={
        <RefreshControl
          refreshing={records.isRefetching}
          onRefresh={() => {
            void outbox.syncNow();
            void records.refetch();
            void fleet.refetch();
          }}
        />
      }
    >
      <Title>{t("maintenance.title")}</Title>
      {hasPermission(membership.role, "maintenance:log") ? (
        <Button
          label={`+ ${t("maintenance.report")}`}
          onPress={() => router.push(`/org/${slug}/report-breakdown`)}
        />
      ) : null}
      <OutboxPanel
        entries={outbox.entries}
        kind="breakdown"
        syncing={outbox.syncing}
        onSync={() => void outbox.syncNow()}
        onRemove={(id) => void outbox.remove(id)}
        t={t}
      />
      {records.isPending ? (
        <Loading />
      ) : records.isError ? (
        <Alert>{t("errors.network")}</Alert>
      ) : records.data.length === 0 ? (
        <Card>
          <Icon name="wrench" size={32} color={colors.brandDark} />
          <Title>{t("maintenance.empty.title")}</Title>
          <Muted>{isManager ? t("maintenance.empty.body") : t("maintenance.empty.operator")}</Muted>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {records.data.map((r) => (
            <View key={r.id} style={s.row}>
              <Text style={s.main}>
                {fleet.data?.machines.find((m) => m.id === r.machineId)?.name ??
                  t("jobs.machineMissing")}{" "}
                · {t(maintenanceKindLabelKey(r.kind))}
              </Text>
              <Text style={s.meta}>
                {formatDateIN(r.reportedOn, locale)} · {t(maintenanceStatusLabelKey(r.status))}
              </Text>
              <Text style={s.meta} numberOfLines={2}>
                {r.description}
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
  row: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 2,
  },
  main: { fontSize: 16, fontWeight: "600", color: colors.ink },
  meta: { fontSize: 14, color: colors.inkMuted },
});
