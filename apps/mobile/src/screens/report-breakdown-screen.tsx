import { todayIST } from "@agrifleet/domain";
import { maintenanceSchema } from "@agrifleet/validation";
import { colors } from "@agrifleet/ui-tokens";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Alert, Button, ChoiceCards, Loading, Muted, TextField, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { useOutbox } from "@/lib/use-outbox";

/** Report a breakdown from the field. Works offline; the machine goes "in repair" once it syncs. */
export function ReportBreakdownScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);
  const machines = fleet.data?.machines ?? [];
  const [machineId, setMachineId] = useState<string>();
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  if (!membership) return null;
  if (fleet.isPending) return <Loading />;
  if (machines.length === 0) {
    return (
      <ScrollView contentContainerStyle={s.page}>
        <Title>{t("maintenance.report.title")}</Title>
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
      kind: "breakdown" as const,
      status: "open" as const,
      reportedOn: todayIST(),
      description,
    };
    const parsed = maintenanceSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setSaving(true);
    try {
      await outbox.add(values, "breakdown");
      router.back();
    } catch {
      setFormError("errors.unknown");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Title>{t("maintenance.report.title")}</Title>
      {formError ? <Alert>{t(formError)}</Alert> : null}
      <ChoiceCards
        legend={t("maintenance.field.machine")}
        options={machines.map((m) => ({ value: m.id, label: m.name }))}
        value={chosen}
        onChange={setMachineId}
      />
      <TextField
        label={t("maintenance.field.description")}
        value={description}
        onChangeText={setDescription}
        multiline
        error={error ? t(error) : undefined}
      />
      <Muted>{t("maintenance.machineInRepair")}</Muted>
      <Button
        label={t("maintenance.report")}
        loading={saving}
        loadingLabel={t("maintenance.saving")}
        onPress={() => void save()}
      />
      <Muted>{t("jobs.offline.saved")}</Muted>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
});
