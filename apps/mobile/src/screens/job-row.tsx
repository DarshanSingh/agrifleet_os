import type { CatalogItem, Job, Machine } from "@agrifleet/db";
import { formatDateIN, formatQuantity, jobStatusLabelKey, type JobStatus } from "@agrifleet/domain";
import type { Locale, Translate } from "@agrifleet/i18n";
import { colors } from "@agrifleet/ui-tokens";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { unitName } from "@/lib/labels";

const BADGE: Record<JobStatus, { bg: string; fg: string }> = {
  booked: { bg: colors.brandTint, fg: colors.brandDark },
  in_progress: { bg: colors.warningTint, fg: colors.ink },
  done: { bg: colors.successTint, fg: colors.success },
  cancelled: { bg: colors.canvas, fg: colors.inkMuted },
};

/** One job in a list. Pure, so it can be tested without a network. */
export function JobRow({
  job,
  machines,
  units,
  t,
  locale,
  onPress,
}: {
  job: Job;
  machines: readonly Machine[];
  units: readonly CatalogItem[];
  t: Translate;
  locale: Locale;
  onPress?: () => void;
}) {
  const machine = machines.find((m) => m.id === job.machineId)?.name ?? t("jobs.machineMissing");
  const qty =
    job.quantity !== null
      ? `${formatQuantity(job.quantity)} ${unitName(
          units.find((u) => u.id === job.unitId),
          t,
        )}`
      : null;
  const badge = BADGE[job.status];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.85 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.name}>
          {job.farmerName ?? t("common.notSet")}
          {job.village ? <Text style={s.meta}> · {job.village}</Text> : null}
        </Text>
        <Text style={s.meta}>
          {machine} · {formatDateIN(job.workDate, locale)}
        </Text>
        {qty ? <Text style={s.qty}>{qty}</Text> : null}
      </View>
      <Text style={[s.badge, { backgroundColor: badge.bg, color: badge.fg }]}>
        {t(jobStatusLabelKey(job.status))}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minHeight: 64,
  },
  name: { fontSize: 17, fontWeight: "600", color: colors.ink },
  meta: { fontSize: 14, color: colors.inkMuted, fontWeight: "400" },
  qty: { fontSize: 15, color: colors.ink, fontWeight: "500", marginTop: 4 },
  badge: {
    alignSelf: "flex-start",
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
});
