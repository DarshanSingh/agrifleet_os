import { colors } from "@agrifleet/ui-tokens";
import { Redirect, Tabs, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Icon, Loading, Muted, Screen, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { planTabs, TAB_SCREENS } from "@/lib/tabs";

/**
 * Bottom tabs for one business. Which tabs appear comes from the role, using
 * the same rules as the web app (packages/domain). Not a member -> not found.
 */
export default function OrgLayout() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { session, t, rememberOrg } = useAppState();
  const memberships = useMemberships();
  const membership = memberships.data?.find((m) => m.slug === slug);

  useEffect(() => {
    if (membership) rememberOrg(membership.slug);
  }, [membership, rememberOrg]);

  if (!session) return <Redirect href="/sign-in" />;
  if (memberships.isPending) return <Loading />;
  if (!membership) {
    return (
      <Screen>
        <Title>404</Title>
        <Muted>{t("errors.forbidden")}</Muted>
      </Screen>
    );
  }

  const plan = planTabs(membership.role, t);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandDark,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { minHeight: 64, paddingTop: 6, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
      }}
    >
      {TAB_SCREENS.map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: plan.labels[name],
            tabBarIcon: ({ color }) => (
              <Icon name={plan.icons[name]} {...(typeof color === "string" ? { color } : {})} />
            ),
            ...(plan.visible.includes(name) ? {} : { href: null }),
          }}
        />
      ))}
      <Tabs.Screen name="module/[id]" options={{ href: null }} />
      <Tabs.Screen name="log-work" options={{ href: null }} />
      <Tabs.Screen name="job/[id]" options={{ href: null }} />
      <Tabs.Screen name="add-fuel" options={{ href: null }} />
      <Tabs.Screen name="report-breakdown" options={{ href: null }} />
    </Tabs>
  );
}
