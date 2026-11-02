import { hasPermission } from "@agrifleet/domain";
import { listJobs } from "@agrifleet/db";
import { colors } from "@agrifleet/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Alert, Button, Card, Icon, Loading, Muted, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { getSupabase } from "@/lib/supabase";
import { useOutbox } from "@/lib/use-outbox";
import { JobRow } from "./job-row";
import { OutboxPanel } from "./outbox-panel";

/** My jobs (operators) / all jobs (managers), plus entries waiting to sync. */
export function JobsScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);

  const jobs = useQuery({
    queryKey: ["jobs", orgId],
    enabled: Boolean(orgId),
    queryFn: () => listJobs(getSupabase(), orgId ?? "", { limit: 100 }),
    staleTime: 30_000,
  });

  if (!membership) return null;
  const canLog = hasPermission(membership.role, "jobs:create");
  const isManager = hasPermission(membership.role, "jobs:manage");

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

      <OutboxPanel
        entries={outbox.entries}
        kind="job"
        syncing={outbox.syncing}
        onSync={() => void outbox.syncNow()}
        onRemove={(id) => void outbox.remove(id)}
        t={t}
      />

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
});
