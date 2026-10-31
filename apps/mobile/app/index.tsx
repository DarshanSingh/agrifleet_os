import { Redirect } from "expo-router";
import { Button, Loading, Muted, Screen, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";

/** Decides where to go: sign-in, onboarding, or the last opened business. */
export default function Index() {
  const { ready, session, lastOrg, t } = useAppState();
  const memberships = useMemberships();

  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/sign-in" />;
  if (memberships.isPending) return <Loading />;
  if (memberships.isError) {
    return (
      <Screen>
        <Title>{t("errors.network")}</Title>
        <Muted>{t("home.loadError")}</Muted>
        <Button label={t("common.retry")} onPress={() => void memberships.refetch()} />
      </Screen>
    );
  }
  const list = memberships.data;
  if (list.length === 0) return <Redirect href="/onboarding" />;
  const target = list.find((m) => m.slug === lastOrg) ?? list[0];
  if (!target) return <Redirect href="/onboarding" />;
  return <Redirect href={{ pathname: "/org/[slug]/dashboard", params: { slug: target.slug } }} />;
}
