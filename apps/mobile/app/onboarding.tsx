import { Redirect, router } from "expo-router";
import { Button, Muted, Screen, Title } from "@/components/ui";
import { useAppState } from "@/lib/app-state";
import { getSupabase } from "@/lib/supabase";
import { CreateOrgForm } from "@/screens/create-org-form";

export default function Onboarding() {
  const { session, t, rememberOrg } = useAppState();
  if (!session) return <Redirect href="/sign-in" />;
  return (
    <Screen>
      <Title>{t("onboarding.title")}</Title>
      <Muted>{t("onboarding.subtitle")}</Muted>
      <CreateOrgForm
        onCreated={(org) => {
          rememberOrg(org.slug);
          router.replace({ pathname: "/org/[slug]/dashboard", params: { slug: org.slug } });
        }}
      />
      <Button
        variant="secondary"
        label={t("auth.signOut")}
        onPress={() => void getSupabase().auth.signOut()}
      />
    </Screen>
  );
}
