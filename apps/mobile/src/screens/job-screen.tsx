import { DB_ERROR_MESSAGE_KEYS, DbError, getJob, progressJob } from "@agrifleet/db";
import {
  formatDateIN,
  formatIndianPhone,
  formatQuantity,
  hasPermission,
  jobStatusLabelKey,
  nextJobStatuses,
} from "@agrifleet/domain";
import { colors } from "@agrifleet/ui-tokens";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Alert, Button, Card, Loading, Muted, TextField, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { unitName } from "@/lib/labels";
import { getSupabase } from "@/lib/supabase";

/** One job: details, Start, and Mark done with the quantity. Needs a connection. */
export function JobScreen() {
  const { slug, id } = useLocalSearchParams<{ slug: string; id: string }>();
  const { t, locale, session } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const queryClient = useQueryClient();
  const [finishing, setFinishing] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [bales, setBales] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const job = useQuery({
    queryKey: ["job", orgId, id],
    enabled: Boolean(orgId && id),
    queryFn: () => getJob(getSupabase(), orgId ?? "", id ?? ""),
  });

  if (!membership) return null;
  if (job.isPending) return <Loading />;
  if (job.isError || !job.data) {
    return (
      <ScrollView contentContainerStyle={s.page}>
        <Alert>{t(job.isError ? "errors.network" : "errors.notFound")}</Alert>
      </ScrollView>
    );
  }
  const j = job.data;
  const isManager = hasPermission(membership.role, "jobs:manage");
  const mine = j.operatorId === session?.user.id;
  const next = isManager || mine ? nextJobStatuses(j.status, isManager) : [];
  const unit = unitName(
    fleet.data?.catalog.units.find((u) => u.id === j.unitId),
    t,
  );

  const act = async (values: {
    status: "in_progress" | "done";
    quantity?: string;
    baleCount?: string;
  }) => {
    setBusy(true);
    setError(undefined);
    try {
      await progressJob(getSupabase(), orgId ?? "", j.id, values);
      setFinishing(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["job", orgId, id] }),
        queryClient.invalidateQueries({ queryKey: ["jobs", orgId] }),
      ]);
    } catch (e) {
      if (e instanceof DbError)
        setError(Object.values(e.fieldErrors)[0] ?? DB_ERROR_MESSAGE_KEYS[e.code]);
      else setError("errors.network");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Title>{j.farmerName ?? t("common.notSet")}</Title>
      <Muted>{t(jobStatusLabelKey(j.status))}</Muted>
      {error ? <Alert>{t(error)}</Alert> : null}
      <Card>
        {(
          [
            [t("jobs.field.date"), formatDateIN(j.workDate, locale)],
            [
              t("jobs.field.machine"),
              fleet.data?.machines.find((m) => m.id === j.machineId)?.name ?? "—",
            ],
            [
              t("jobs.field.quantity"),
              j.quantity !== null ? `${formatQuantity(j.quantity)} ${unit}` : "—",
            ],
            [t("jobs.field.village"), j.village ?? "—"],
          ] as const
        ).map(([k, v]) => (
          <View key={k} style={s.row}>
            <Text style={s.key}>{k}</Text>
            <Text style={s.value}>{v}</Text>
          </View>
        ))}
        {j.farmerPhone ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`tel:${j.farmerPhone}`)}
            style={s.row}
          >
            <Text style={s.key}>{t("jobs.field.farmerPhone")}</Text>
            <Text style={[s.value, { color: colors.brandDark, textDecorationLine: "underline" }]}>
              {formatIndianPhone(j.farmerPhone)}
            </Text>
          </Pressable>
        ) : null}
      </Card>

      {finishing ? (
        <View style={{ gap: 12 }}>
          <TextField
            label={`${t("jobs.field.quantity")} (${unit})`}
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
          />
          <TextField
            label={t("jobs.field.bales")}
            value={bales}
            onChangeText={setBales}
            keyboardType="number-pad"
          />
          <Button
            label={t("jobs.action.finish")}
            loading={busy}
            onPress={() => void act({ status: "done", quantity, baleCount: bales })}
          />
          <Button
            variant="secondary"
            label={t("common.cancel")}
            onPress={() => setFinishing(false)}
          />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {j.status === "booked" && next.includes("in_progress") ? (
            <Button
              label={t("jobs.action.start")}
              loading={busy}
              onPress={() => void act({ status: "in_progress" })}
            />
          ) : null}
          {next.includes("done") ? (
            <Button
              variant={j.status === "booked" ? "secondary" : "primary"}
              label={t("jobs.action.finish")}
              onPress={() => {
                setQuantity(j.quantity !== null ? formatQuantity(j.quantity) : "");
                setFinishing(true);
              }}
            />
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    minHeight: 44,
  },
  key: { color: colors.inkMuted, fontSize: 15 },
  value: { color: colors.ink, fontSize: 15, fontWeight: "600", flexShrink: 1, textAlign: "right" },
});
