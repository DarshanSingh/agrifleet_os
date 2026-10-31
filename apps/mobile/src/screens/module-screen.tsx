import { NAV_ITEMS, canAccessPath } from "@agrifleet/domain";
import { useLocalSearchParams } from "expo-router";
import { Card, Icon, Muted, Screen, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";

/**
 * Placeholder for modules not built yet. Checks access with the same rule as
 * the web app, so a deep link can't open a screen the role may not see.
 */
export function ModuleScreen({ id }: { id: string | undefined }) {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const item = NAV_ITEMS.find((i) => i.id === id);

  if (!membership || !item || !canAccessPath(membership.role, item.path)) {
    return (
      <Screen>
        <Title>404</Title>
        <Muted>{t("errors.forbidden")}</Muted>
      </Screen>
    );
  }

  const name = t(item.labelKey);
  return (
    <Screen>
      <Card>
        <Icon name={item.icon} size={36} color="#075C42" />
        <Title>{t("comingSoon.title", { module: name })}</Title>
        <Muted>{t("comingSoon.body")}</Muted>
      </Card>
    </Screen>
  );
}
