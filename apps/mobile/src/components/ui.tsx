import type { NavIcon as NavIconName } from "@agrifleet/domain";
import { LOCALES, translate, type Locale } from "@agrifleet/i18n";
import { colors, MIN_TOUCH_TARGET } from "@agrifleet/ui-tokens";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Map our nav icon names to the bundled Material Community Icons set (offline). */
const ICONS: Record<NavIconName | "more", keyof typeof MaterialCommunityIcons.glyphMap> = {
  home: "home-outline",
  tractor: "tractor",
  users: "account-group-outline",
  clipboard: "clipboard-text-outline",
  "hard-hat": "hard-hat",
  wallet: "wallet-outline",
  fuel: "gas-station-outline",
  wrench: "wrench-outline",
  chart: "chart-bar",
  settings: "cog-outline",
  "user-cog": "account-cog-outline",
  more: "dots-horizontal",
};

export function Icon({
  name,
  size = 22,
  color = colors.ink,
}: {
  name: NavIconName | "more";
  size?: number;
  color?: string;
}) {
  return (
    <MaterialCommunityIcons
      name={ICONS[name]}
      size={size}
      color={color}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={s.screen} edges={["top", "left", "right"]}>
      {scroll ? (
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[s.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={s.title}>
      {children}
    </Text>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={s.muted}>{children}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

export function Button({
  label,
  onPress,
  loading = false,
  loadingLabel,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  loadingLabel?: string;
  variant?: "primary" | "secondary";
}) {
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        primary ? s.buttonPrimary : s.buttonSecondary,
        pressed && { opacity: 0.85 },
      ]}
    >
      {loading ? <ActivityIndicator color={primary ? colors.onBrand : colors.brandDark} /> : null}
      <Text style={[s.buttonText, { color: primary ? colors.onBrand : colors.ink }]}>
        {loading && loadingLabel ? loadingLabel : label}
      </Text>
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  hint,
  secure = false,
  revealLabels,
  ...props
}: TextInputProps & {
  label: string;
  error?: string | undefined;
  hint?: string;
  secure?: boolean;
  revealLabels?: { show: string; hide: string };
}) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.inkMuted}
          secureTextEntry={secure && !revealed}
          style={[
            s.input,
            error ? { borderColor: colors.danger } : null,
            revealLabels ? { paddingRight: 96 } : null,
          ]}
          {...props}
        />
        {revealLabels ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setRevealed((v) => !v)}
            style={s.reveal}
          >
            <Text style={s.revealText}>{revealed ? revealLabels.hide : revealLabels.show}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={s.error}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={s.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Alert({
  tone = "danger",
  children,
}: {
  tone?: "danger" | "success";
  children: ReactNode;
}) {
  const danger = tone === "danger";
  return (
    <View
      accessibilityRole="alert"
      style={[s.alert, { backgroundColor: danger ? colors.dangerTint : colors.successTint }]}
    >
      <Text style={{ color: danger ? colors.danger : colors.success, fontSize: 15 }}>
        {children}
      </Text>
    </View>
  );
}

export function ChoiceCards({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={s.field} accessibilityRole="radiogroup" accessibilityLabel={legend}>
      <Text style={s.label}>{legend}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value || "none"}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              style={[s.choice, on && s.choiceOn]}
            >
              <Text style={[s.choiceText, on && { color: colors.brandDark, fontWeight: "700" }]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function LanguageToggle({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (l: Locale) => void;
}) {
  return (
    <View
      style={s.toggle}
      accessibilityRole="radiogroup"
      accessibilityLabel={translate(locale, "lang.label")}
    >
      {LOCALES.map((l) => {
        const on = l === locale;
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(l)}
            style={[s.toggleItem, on && { backgroundColor: colors.brandDark }]}
          >
            <Text style={{ color: on ? colors.onBrand : colors.inkMuted, fontWeight: "700" }}>
              {translate(l, `lang.${l}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Loading() {
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={colors.brandDark} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 20, gap: 16 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
  title: { fontSize: 26, fontWeight: "800", color: colors.ink },
  muted: { fontSize: 16, color: colors.inkMuted, lineHeight: 24 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 10,
  },
  button: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 10,
    paddingHorizontal: 20,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPrimary: { backgroundColor: colors.brandDark },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  buttonText: { fontSize: 17, fontWeight: "700" },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: "700", color: colors.ink },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  reveal: {
    position: "absolute",
    right: 4,
    top: 4,
    bottom: 4,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  revealText: { color: colors.brandDark, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 14, fontWeight: "600" },
  hint: { color: colors.inkMuted, fontSize: 14 },
  alert: { borderRadius: 10, padding: 14 },
  choice: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: 96,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  choiceOn: { borderColor: colors.brandDark, backgroundColor: colors.brandTint },
  choiceText: { fontSize: 16, color: colors.ink },
  toggle: {
    flexDirection: "row",
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    padding: 4,
    backgroundColor: colors.surface,
  },
  toggleItem: {
    minHeight: 40,
    minWidth: 72,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
});
