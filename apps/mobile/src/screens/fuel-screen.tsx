import { listFuel } from "@agrifleet/db";
import { formatDateIN, formatINR, hasPermission } from "@agrifleet/domain";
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

/** Recent diesel (own entries for operators) + "Add diesel", which works offline. */
export function FuelScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);
  const fuel = useQuery({
    queryKey: ["fuel", orgId],
    enabled: Boolean(orgId),
    queryFn: () => listFuel(getSupabase(), orgId ?? "", { limit: 50 }),
    staleTime: 30_000,
  });
  if (!membership) return null;
  const showMoney =
    hasPermission(membership.role, "jobs:manage") || hasPermission(membership.role, "finance:view");

  return (
    <ScrollView
      contentContainerStyle={s.page}
      refreshControl={
        <RefreshControl
          refreshing={fuel.isRefetching}
          onRefresh={() => {
            void outbox.syncNow();
            void fuel.refetch();
          }}
        />
      }
    >
      <Title>{t("fuel.title")}</Title>
      {hasPermission(membership.role, "fuel:log") ? (
        <Button label={`+ ${t("fuel.add")}`} onPress={() => router.push(`/org/${slug}/add-fuel`)} />
      ) : null}
      <OutboxPanel
        entries={outbox.entries}
        kind="fuel"
        syncing={outbox.syncing}
        onSync={() => void outbox.syncNow()}
        onRemove={(id) => void outbox.remove(id)}
        t={t}
      />
      {fuel.isPending ? (
        <Loading />
      ) : fuel.isError ? (
        <Alert>{t("errors.network")}</Alert>
      ) : fuel.data.length === 0 ? (
        <Card>
          <Icon name="fuel" size={32} color={colors.brandDark} />
          <Title>{t("fuel.empty.title")}</Title>
          <Muted>{t("fuel.empty.body")}</Muted>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {fuel.data.map((f) => (
            <View key={f.id} style={s.row}>
              <Text style={s.main}>
                {fleet.data?.machines.find((m) => m.id === f.machineId)?.name ??
                  t("jobs.machineMissing")}{" "}
                · {t("fuel.totalLitres", { litres: String(f.litres) })}
              </Text>
              <Text style={s.meta}>
                {formatDateIN(f.filledOn, locale)}
                {showMoney && f.amountPaise !== null
                  ? ` · ${formatINR(f.amountPaise, locale)}`
                  : ""}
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
