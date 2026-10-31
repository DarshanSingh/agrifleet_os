import { Link, Redirect } from "expo-router";
import { Text } from "react-native";
import { LanguageToggle, Muted, Screen, Title } from "@/components/ui";
import { useAppState } from "@/lib/app-state";
import { SignInForm } from "@/screens/auth-forms";

export default function SignIn() {
  const { session, t, locale, setLocale } = useAppState();
  if (session) return <Redirect href="/" />;
  return (
    <Screen>
      <LanguageToggle locale={locale} onChange={setLocale} />
      <Title>{t("auth.signIn.title")}</Title>
      <Muted>{t("auth.signIn.subtitle")}</Muted>
      <SignInForm />
      <Text style={{ textAlign: "center", fontSize: 16 }}>
        {t("auth.signIn.noAccount")}{" "}
        <Link href="/sign-up" style={{ fontWeight: "700", color: "#075C42" }}>
          {t("auth.signIn.toSignUp")}
        </Link>
      </Text>
    </Screen>
  );
}
