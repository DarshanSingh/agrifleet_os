import { navigationFor } from "@agrifleet/domain";
import { colors } from "@agrifleet/ui-tokens";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Card, Icon, LanguageToggle, Screen, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";

/** Everything the role may open that didn't fit in the bottom bar. */
export default function More() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale, setLocale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  if (!membership) return null;

  return (
    <Screen>
      <Title>{t("nav.more")}</Title>
      <Card>
        {navigationFor(membership.role, { includePlanned: true }).map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="link"
            onPress={() =>
              item.id === "dashboard"
                ? router.navigate({
                    pathname: "/org/[slug]/dashboard",
                    params: { slug: membership.slug },
                  })
                : router.navigate({
                    pathname: "/org/[slug]/module/[id]",
                    params: { slug: membership.slug, id: item.id },
                  })
            }
            style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <Icon name={item.icon} color={colors.brandDark} />
            <Text style={{ flex: 1, fontSize: 17, color: colors.ink }}>{t(item.labelKey)}</Text>
            {item.status === "planned" ? (
              <Text style={{ color: colors.inkMuted }}>{t("nav.comingSoon")}</Text>
            ) : null}
          </Pressable>
        ))}
      </Card>
      <View>
        <LanguageToggle locale={locale} onChange={setLocale} />
      </View>
    </Screen>
  );
}
