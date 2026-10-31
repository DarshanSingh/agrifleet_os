import { formatLongDateIN, ROLE_LABEL_KEYS } from "@agrifleet/domain";
import { useLocalSearchParams } from "expo-router";
import { Button, Card, Icon, LanguageToggle, Muted, Screen, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { getSupabase } from "@/lib/supabase";

/** Mobile dashboard: real business info only, empty state until modules exist. */
export default function Dashboard() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale, setLocale } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  if (!membership) return null;

  return (
    <Screen>
      <Muted>{t("dashboard.today", { date: formatLongDateIN(new Date(), locale) })}</Muted>
      <Title>{membership.organizationName}</Title>
      <Muted>{t("dashboard.yourRole", { role: t(ROLE_LABEL_KEYS[membership.role]) })}</Muted>
      <Card>
        <Icon name="tractor" size={32} color="#075C42" />
        <Title>{t("dashboard.empty.title")}</Title>
        <Muted>{t("dashboard.empty.body")}</Muted>
      </Card>
      <LanguageToggle locale={locale} onChange={setLocale} />
      <Button
        variant="secondary"
        label={t("auth.signOut")}
        onPress={() => void getSupabase().auth.signOut()}
      />
    </Screen>
  );
}
