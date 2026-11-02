import type { Catalog, Machine } from "@agrifleet/db";
import { categoryLabelKey, formatINR, statusLabelKey, unitLabelKey } from "@agrifleet/domain";
import type { Locale, Translate } from "@agrifleet/i18n";
import { colors } from "@agrifleet/ui-tokens";
import { StyleSheet, Text, View } from "react-native";
import { Card, Icon, Muted, Title } from "@/components/ui";

const label = (
  item: Catalog["categories"][number] | undefined,
  key: (c: string) => string | null,
  t: Translate,
) => {
  if (!item) return t("common.notSet");
  const k = item.code ? key(item.code) : null;
  return k ? t(k) : (item.name ?? t("common.notSet"));
};

/** Pure list, so it can be tested without a network. */
export function MachineList({
  machines,
  catalog,
  canManage,
  t,
  locale,
}: {
  machines: readonly Machine[];
  catalog: Catalog;
  canManage: boolean;
  t: Translate;
  locale: Locale;
}) {
  if (machines.length === 0) {
    return (
      <Card>
        <Icon name="tractor" size={32} color={colors.brandDark} />
        <Title>{t("machines.empty.title")}</Title>
        <Muted>{canManage ? t("machines.empty.body") : t("machines.empty.viewer")}</Muted>
      </Card>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <Muted>{t("machines.count", { count: machines.length })}</Muted>
      {machines.map((m) => {
        const unit = catalog.units.find((u) => u.id === m.defaultUnitId);
        const rate =
          m.defaultRatePaise === null || !unit
            ? t("machines.rate.none")
            : t("machines.rate.value", {
                rate: formatINR(m.defaultRatePaise, locale),
                unit: label(unit, unitLabelKey, t),
              });
        return (
          <View
            key={m.id}
            style={s.row}
            accessible
            accessibilityLabel={`${m.name}, ${t(statusLabelKey(m.status))}`}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{m.name}</Text>
              <Text style={s.meta}>
                {label(
                  catalog.categories.find((c) => c.id === m.categoryId),
                  categoryLabelKey,
                  t,
                )}
                {m.registrationNo ? ` · ${m.registrationNo}` : ""}
              </Text>
              <Text style={s.rate}>{rate}</Text>
            </View>
            <Text style={[s.badge, m.status === "in_repair" ? s.badgeWarn : null]}>
              {t(statusLabelKey(m.status))}
            </Text>
          </View>
        );
      })}
    </View>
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
  },
  name: { fontSize: 18, fontWeight: "600", color: colors.ink },
  meta: { fontSize: 14, color: colors.inkMuted, marginTop: 2 },
  rate: { fontSize: 15, color: colors.ink, marginTop: 6, fontWeight: "500" },
  badge: {
    alignSelf: "flex-start",
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: colors.successTint,
    color: colors.success,
  },
  badgeWarn: { backgroundColor: colors.warningTint, color: colors.ink },
});
