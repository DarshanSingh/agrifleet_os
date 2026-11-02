import { hasPermission } from "@agrifleet/domain";
import { listJobs } from "@agrifleet/db";
import { colors } from "@agrifleet/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Alert, Button, Card, Icon, Loading, Muted, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { getSupabase } from "@/lib/supabase";
import { useOutbox } from "@/lib/use-outbox";
import { JobRow } from "./job-row";

/** My jobs (operators) / all jobs (managers), plus entries waiting to sync. */
export function JobsScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);
  const [confirmRemove, setConfirmRemove] = useState<string>();

  const jobs = useQuery({
    queryKey: ["jobs", orgId],
    enabled: Boolean(orgId),
    queryFn: () => listJobs(getSupabase(), orgId ?? "", { limit: 100 }),
    staleTime: 30_000,
  });

  if (!membership) return null;
  const canLog = hasPermission(membership.role, "jobs:create");
  const isManager = hasPermission(membership.role, "jobs:manage");
  const pending = outbox.entries.filter((e) => e.state === "pending");
  const failed = outbox.entries.filter((e) => e.state === "failed");

  return (
    <ScrollView
      contentContainerStyle={s.page}
      refreshControl={
        <RefreshControl
          refreshing={jobs.isRefetching}
          onRefresh={() => {
            void outbox.syncNow();
            void jobs.refetch();
            void fleet.refetch();
          }}
        />
      }
    >
      <Title>{isManager ? t("jobs.title") : t("jobs.mine")}</Title>

      {canLog ? (
        <Button label={`+ ${t("jobs.log")}`} onPress={() => router.push(`/org/${slug}/log-work`)} />
      ) : null}

      {pending.length > 0 ? (
        <View style={s.banner} accessibilityLiveRegion="polite">
          <Icon name="clipboard" size={22} color={colors.ink} />
          <Text style={s.bannerText}>{t("jobs.offline.pending", { count: pending.length })}</Text>
          <Button
            variant="secondary"
            label={t("jobs.offline.syncNow")}
            loading={outbox.syncing}
            loadingLabel={t("jobs.offline.syncing")}
            onPress={() => void outbox.syncNow()}
          />
        </View>
      ) : null}

      {failed.map((e) => (
        <View key={e.id} style={s.failed}>
          <Text style={s.failedTitle}>
            {e.values.farmerName ?? "—"} · {e.values.workDate}
          </Text>
          <Text style={{ color: colors.danger }}>
            {t("jobs.offline.failed", { reason: t(e.error ?? "errors.unknown") })}
          </Text>
          {confirmRemove === e.id ? (
            <View style={{ gap: 8 }}>
              <Muted>{t("jobs.offline.confirmRemove")}</Muted>
              <Button
                variant="secondary"
                label={t("jobs.offline.remove")}
                onPress={() => void outbox.remove(e.id)}
              />
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmRemove(e.id)}
              style={s.link}
            >
              <Text style={s.linkText}>{t("jobs.offline.remove")}</Text>
            </Pressable>
          )}
        </View>
      ))}

      {jobs.isPending || fleet.isPending ? (
        <Loading />
      ) : jobs.isError ? (
        <View style={{ gap: 12 }}>
          <Alert>{t("errors.network")}</Alert>
          <Button
            variant="secondary"
            label={t("common.retry")}
            onPress={() => void jobs.refetch()}
          />
        </View>
      ) : jobs.data.length === 0 ? (
        <Card>
          <Icon name="clipboard" size={32} color={colors.brandDark} />
          <Title>{t("jobs.empty.title")}</Title>
          <Muted>{isManager ? t("jobs.empty.body") : t("jobs.empty.operator")}</Muted>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          <Muted>{t("jobs.count", { count: jobs.data.length })}</Muted>
          {jobs.data.map((j) => (
            <JobRow
              key={j.id}
              job={j}
              machines={fleet.data?.machines ?? []}
              units={fleet.data?.catalog.units ?? []}
              t={t}
              locale={locale}
              onPress={() => router.push(`/org/${slug}/job/${j.id}`)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
  banner: {
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.warningTint,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bannerText: { fontSize: 15, color: colors.ink, fontWeight: "600" },
  failed: {
    gap: 6,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.dangerTint,
  },
  failedTitle: { fontSize: 16, fontWeight: "600", color: colors.ink },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { color: colors.brandDark, fontWeight: "700", textDecorationLine: "underline" },
});
