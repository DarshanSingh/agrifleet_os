import { formatINR, jobAmountPaise, parseQuantityThousandths, todayIST } from "@agrifleet/domain";
import { jobSchema, type JobFormValues, type JobInput } from "@agrifleet/validation";
import { colors } from "@agrifleet/ui-tokens";
import { zodResolver } from "@hookform/resolvers/zod";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ScrollView, StyleSheet, Text } from "react-native";
import { Alert, Button, ChoiceCards, Loading, Muted, TextField, Title } from "@/components/ui";
import { useAppState, useMemberships } from "@/lib/app-state";
import { useFleet } from "@/lib/fleet-cache";
import { unitName } from "@/lib/labels";
import { useOutbox } from "@/lib/use-outbox";

/**
 * Log finished (or started) field work. Works with no signal: the entry is
 * saved on the phone first and synced in the background.
 * The rate is never typed here: the database applies the machine's rate.
 */
export function LogWorkScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale, session } = useAppState();
  const membership = useMemberships().data?.find((m) => m.slug === slug);
  const orgId = membership?.organizationId;
  const fleet = useFleet(orgId);
  const outbox = useOutbox(orgId);
  const [formError, setFormError] = useState<string>();

  const machines = fleet.data?.machines ?? [];
  const units = (fleet.data?.catalog.units ?? []).filter((u) => u.active);
  const first = machines[0];

  const { control, handleSubmit, setValue, getValues, formState } = useForm<
    JobFormValues,
    unknown,
    JobInput
  >({
    resolver: zodResolver(jobSchema),
    values: {
      machineId: first?.id ?? "",
      unitId: first?.defaultUnitId ?? "",
      farmerName: "",
      farmerPhone: "",
      village: "",
      quantity: "",
      baleCount: "",
      status: "done",
      workDate: todayIST(),
      notes: "",
    },
    resetOptions: { keepDirtyValues: true },
  });
  const [machineId, unitId, quantity, status] = useWatch({
    control,
    name: ["machineId", "unitId", "quantity", "status"],
  });
  const machine = machines.find((m) => m.id === machineId);
  const rate = machine && machine.defaultUnitId === unitId ? machine.defaultRatePaise : null;
  const q = quantity ? parseQuantityThousandths(quantity) : null;

  if (!membership) return null;
  if (fleet.isPending) return <Loading />;
  if (machines.length === 0) {
    return (
      <ScrollView contentContainerStyle={s.page}>
        <Title>{t("jobs.log.title")}</Title>
        <Alert>{fleet.isError ? t("jobs.offline.noMachines") : t("jobs.empty.needMachine")}</Alert>
      </ScrollView>
    );
  }

  const submit = handleSubmit(async () => {
    setFormError(undefined);
    const raw = getValues();
    try {
      await outbox.add({
        ...raw,
        id: randomUUID(),
        clientCreatedAt: new Date().toISOString(),
        operatorId: session?.user.id ?? "",
        workDate: todayIST(),
      } as JobFormValues & { id: string; clientCreatedAt: string });
      router.back();
    } catch {
      setFormError("errors.unknown");
    }
  });
  const err = (k?: string) => (k ? t(k) : undefined);

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Title>{t("jobs.log.title")}</Title>
      {fleet.data?.fromCache ? <Muted>{t("jobs.offline.saved")}</Muted> : null}
      {formError ? <Alert>{t(formError)}</Alert> : null}

      <Controller
        control={control}
        name="machineId"
        render={({ field }) => (
          <ChoiceCards
            legend={t("jobs.field.machine")}
            options={machines.map((m) => ({ value: m.id, label: m.name }))}
            value={field.value}
            onChange={(v) => {
              field.onChange(v);
              const m = machines.find((x) => x.id === v);
              if (m?.defaultUnitId) setValue("unitId", m.defaultUnitId);
            }}
          />
        )}
      />
      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          <ChoiceCards
            legend={t("jobs.field.status")}
            options={[
              { value: "done", label: t("jobs.status.done") },
              { value: "in_progress", label: t("jobs.status.in_progress") },
            ]}
            value={field.value ?? "done"}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="farmerName"
        render={({ field, fieldState }) => (
          <TextField
            label={t("jobs.field.farmer")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoCapitalize="words"
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="farmerPhone"
        render={({ field, fieldState }) => (
          <TextField
            label={t("jobs.field.farmerPhone")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            keyboardType="phone-pad"
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="village"
        render={({ field, fieldState }) => (
          <TextField
            label={t("jobs.field.village")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="unitId"
        render={({ field, fieldState }) => (
          <>
            <ChoiceCards
              legend={t("jobs.field.unit")}
              options={units.map((u) => ({ value: u.id, label: unitName(u, t) }))}
              value={field.value ?? ""}
              onChange={field.onChange}
            />
            {fieldState.error?.message ? (
              <Text style={s.error}>{t(fieldState.error.message)}</Text>
            ) : null}
          </>
        )}
      />
      <Controller
        control={control}
        name="quantity"
        render={({ field, fieldState }) => (
          <TextField
            label={t("jobs.field.quantity")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            keyboardType="decimal-pad"
            {...(status === "done" ? { hint: t("jobs.field.quantity.hint") } : {})}
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Controller
        control={control}
        name="baleCount"
        render={({ field, fieldState }) => (
          <TextField
            label={t("jobs.field.bales")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            keyboardType="number-pad"
            error={err(fieldState.error?.message)}
          />
        )}
      />
      {rate !== null ? (
        <Text style={s.amount}>
          {q !== null
            ? t("jobs.amount.preview", { amount: formatINR(jobAmountPaise(q, rate), locale) })
            : t("jobs.field.rate.default", { rate: formatINR(rate, locale) })}
        </Text>
      ) : null}
      <Controller
        control={control}
        name="notes"
        render={({ field, fieldState }) => (
          <TextField
            label={t("jobs.field.notes")}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            multiline
            error={err(fieldState.error?.message)}
          />
        )}
      />
      <Button
        label={t("jobs.save")}
        loading={formState.isSubmitting}
        loadingLabel={t("jobs.saving")}
        onPress={() => void submit()}
      />
      <Muted>{t("jobs.offline.saved")}</Muted>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, backgroundColor: colors.canvas, flexGrow: 1 },
  amount: { fontSize: 18, fontWeight: "700", color: colors.ink },
  error: { color: colors.danger, fontSize: 14 },
});
