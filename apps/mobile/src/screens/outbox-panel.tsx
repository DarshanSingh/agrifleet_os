import type { Translate } from "@agrifleet/i18n";
import { colors } from "@agrifleet/ui-tokens";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Icon, Muted } from "@/components/ui";
import type { OutboxEntry, OutboxKind } from "@/lib/outbox";

type Values = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** One line that tells the person which entry this is. */
export function describeEntry(e: OutboxEntry, t: Translate): string {
  const v = e.values as Values;
  switch (e.kind ?? "job") {
    case "fuel":
      return `${t("fuel.totalLitres", { litres: str(v["litres"]) })} · ${str(v["filledOn"])}`;
    case "breakdown":
      return `${str(v["description"]).slice(0, 40)} · ${str(v["reportedOn"])}`;
    default:
      return `${str(v["farmerName"]) || "—"} · ${str(v["workDate"])}`;
  }
}

/** Waiting-to-sync banner and rejected entries, for one kind of entry. */
export function OutboxPanel({
  entries,
  kind,
  syncing,
  onSync,
  onRemove,
  t,
}: {
  entries: readonly OutboxEntry[];
  kind: OutboxKind;
  syncing: boolean;
  onSync: () => void;
  onRemove: (id: string) => void;
  t: Translate;
}) {
  const [confirm, setConfirm] = useState<string>();
  const mine = entries.filter((e) => (e.kind ?? "job") === kind);
  const pending = mine.filter((e) => e.state === "pending");
  const failed = mine.filter((e) => e.state === "failed");
  return (
    <>
      {pending.length > 0 ? (
        <View style={s.banner} accessibilityLiveRegion="polite">
          <Icon name="clipboard" size={22} color={colors.ink} />
          <Text style={s.bannerText}>{t("jobs.offline.pending", { count: pending.length })}</Text>
          <Button
            variant="secondary"
            label={t("jobs.offline.syncNow")}
            loading={syncing}
            loadingLabel={t("jobs.offline.syncing")}
            onPress={onSync}
          />
        </View>
      ) : null}
      {failed.map((e) => (
        <View key={e.id} style={s.failed}>
          <Text style={s.failedTitle}>{describeEntry(e, t)}</Text>
          <Text style={{ color: colors.danger }}>
            {t("jobs.offline.failed", { reason: t(e.error ?? "errors.unknown") })}
          </Text>
          {confirm === e.id ? (
            <View style={{ gap: 8 }}>
              <Muted>{t("jobs.offline.confirmRemove")}</Muted>
              <Button
                variant="secondary"
                label={t("jobs.offline.remove")}
                onPress={() => onRemove(e.id)}
              />
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setConfirm(e.id)} style={s.link}>
              <Text style={s.linkText}>{t("jobs.offline.remove")}</Text>
            </Pressable>
          )}
        </View>
      ))}
    </>
  );
}

const s = StyleSheet.create({
  banner: {
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.warningTint,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bannerText: { fontSize: 15, color: colors.ink, fontWeight: "600" },
  failed: { gap: 6, padding: 14, borderRadius: 12, backgroundColor: colors.dangerTint },
  failedTitle: { fontSize: 16, fontWeight: "600", color: colors.ink },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { color: colors.brandDark, fontWeight: "700", textDecorationLine: "underline" },
});
