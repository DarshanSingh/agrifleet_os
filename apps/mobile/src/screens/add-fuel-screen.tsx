import { todayIST } from "@agrifleet/domain";
import { fuelSchema } from "@agrifleet/validation";
import { colors } from "@agrifleet/ui-tokens";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Alert, Button, ChoiceCards, Loading, Muted, TextField, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { useOutbox } from "@/lib/use-outbox";

type Field = "litres" | "amount" | "meterReading" | "station" | "machineId";

/** Diesel entry. Saved on the phone first, synced when online. */
export function AddFuelScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, session } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);
  const machines = fleet.data?.machines ?? [];
  const [machineId, setMachineId] = useState<string>();
  const [litres, setLitres] = useState("");
  const [amount, setAmount] = useState("");
  const [meter, setMeter] = useState("");
  const [station, setStation] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  if (!membership) return null;
  if (fleet.isPending) return <Loading />;
  if (machines.length === 0) {
    return (
      <ScrollView contentContainerStyle={s.page}>
        <Title>{t("fuel.new.title")}</Title>
        <Alert>{fleet.isError ? t("jobs.offline.noMachines") : t("jobs.empty.needMachine")}</Alert>
      </ScrollView>
    );
  }
  const chosen = machineId ?? machines[0]?.id ?? "";

  const save = async () => {
    const values = {
      id: randomUUID(),
      clientCreatedAt: new Date().toISOString(),
      machineId: chosen,
      operatorId: session?.user.id ?? "",
      filledOn: todayIST(),
      litres,
      amount,
      meterReading: meter,
      station,
    };
    const parsed = fuelSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const i of parsed.error.issues) next[i.path[0] as Field] ??= i.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await outbox.add(values, "fuel");
      router.back();
    } catch {
      setFormError("errors.unknown");
    } finally {
      setSaving(false);
    }
  };
  const err = (f: Field) => (errors[f] ? t(errors[f]) : undefined);

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Title>{t("fuel.new.title")}</Title>
      {formError ? <Alert>{t(formError)}</Alert> : null}
      <ChoiceCards
        legend={t("fuel.field.machine")}
        options={machines.map((m) => ({ value: m.id, label: m.name }))}
        value={chosen}
        onChange={setMachineId}
      />
      <TextField
        label={t("fuel.field.litres")}
        value={litres}
        onChangeText={setLitres}
        keyboardType="decimal-pad"
        error={err("litres")}
      />
      <TextField
        label={t("fuel.field.amount")}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        hint={t("fuel.field.amount.hint")}
        error={err("amount")}
      />
      <TextField
        label={t("fuel.field.meter")}
        value={meter}
        onChangeText={setMeter}
        keyboardType="decimal-pad"
        error={err("meterReading")}
      />
      <TextField
        label={t("fuel.field.station")}
        value={station}
        onChangeText={setStation}
        error={err("station")}
      />
      <Button
        label={t("fuel.save")}
        loading={saving}
        loadingLabel={t("fuel.saving")}
        onPress={() => void save()}
      />
      <Muted>{t("jobs.offline.saved")}</Muted>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
});
