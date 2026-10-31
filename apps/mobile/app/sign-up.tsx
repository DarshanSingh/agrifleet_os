import { Link, Redirect } from "expo-router";
import { Text } from "react-native";
import { LanguageToggle, Muted, Screen, Title } from "@/components/ui";
import { useAppState } from "@/lib/app-state";
import { SignUpForm } from "@/screens/auth-forms";

export default function SignUp() {
  const { session, t, locale, setLocale } = useAppState();
  if (session) return <Redirect href="/" />;
  return (
    <Screen>
      <LanguageToggle locale={locale} onChange={setLocale} />
      <Title>{t("auth.signUp.title")}</Title>
      <Muted>{t("auth.signUp.subtitle")}</Muted>
      <SignUpForm />
      <Text style={{ textAlign: "center", fontSize: 16 }}>
        {t("auth.signUp.haveAccount")}{" "}
        <Link href="/sign-in" style={{ fontWeight: "700", color: "#075C42" }}>
          {t("auth.signUp.toSignIn")}
        </Link>
      </Text>
    </Screen>
  );
}
