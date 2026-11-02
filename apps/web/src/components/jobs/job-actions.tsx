"use client";

import { nextJobStatuses, type JobStatus } from "@agrifleet/domain";
import { translator, type Locale } from "@agrifleet/i18n";
import { jobProgressSchema } from "@agrifleet/validation";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { progressJobAction, setJobStatusAction, type JobResult } from "@/app/actions/jobs";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";

/** Start / finish (with quantity) / cancel / reopen, limited to what this person may do. */
export function JobActions({
  locale,
  orgId,
  slug,
  jobId,
  status,
  isManager,
  initialQuantity,
}: {
  locale: Locale;
  orgId: string;
  slug: string;
  jobId: string;
  status: JobStatus;
  isManager: boolean;
  initialQuantity: string;
}) {
  const t = translator(locale);
  const router = useRouter();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [finishing, setFinishing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [bales, setBales] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const next = nextJobStatuses(status, isManager);

  const run = async (key: string, fn: () => Promise<JobResult>) => {
    setBusy(key);
    setError(undefined);
    const res = await fn().catch((): JobResult => ({ ok: false, formError: "errors.unknown" }));
    setBusy(undefined);
    if (res.ok) {
      setFinishing(false);
      setConfirmCancel(false);
      router.refresh();
    } else {
      setFieldError(res.fieldErrors?.["quantity"]);
      setError(res.formError);
    }
  };

  const finish = () => {
    const parsed = jobProgressSchema.safeParse({ status: "done", quantity, baleCount: bales });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    void run("done", () =>
      progressJobAction(orgId, slug, jobId, { status: "done", quantity, baleCount: bales }),
    );
  };

  if (next.length === 0) return null;

  return (
    <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
      {error ? <Alert tone="danger">{t(error)}</Alert> : null}
      {finishing ? (
        <div className="flex flex-col gap-4">
          <h2 className="font-semibold text-ink">{t("jobs.action.finishTitle")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t("jobs.field.quantity")}
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              hint={t("jobs.field.quantity.hint")}
              error={fieldError ? t(fieldError) : undefined}
            />
            <TextField
              label={t("jobs.field.bales")}
              inputMode="numeric"
              value={bales}
              onChange={(e) => setBales(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button loading={busy === "done"} onClick={finish}>
              {t("jobs.action.finish")}
            </Button>
            <Button variant="ghost" onClick={() => setFinishing(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {next.includes("in_progress") && status === "booked" ? (
            <Button
              loading={busy === "in_progress"}
              onClick={() =>
                void run("in_progress", () =>
                  progressJobAction(orgId, slug, jobId, { status: "in_progress" }),
                )
              }
            >
              {t("jobs.action.start")}
            </Button>
          ) : null}
          {next.includes("done") ? (
            <Button
              variant={status === "booked" ? "secondary" : "primary"}
              onClick={() => setFinishing(true)}
            >
              {t("jobs.action.finish")}
            </Button>
          ) : null}
          {isManager && (status === "done" || status === "cancelled") ? (
            <Button
              variant="secondary"
              loading={busy === "booked"}
              onClick={() =>
                void run("booked", () => setJobStatusAction(orgId, slug, jobId, "booked"))
              }
            >
              {t("jobs.action.reopen")}
            </Button>
          ) : null}
          {next.includes("cancelled") ? (
            confirmCancel ? (
              <Button
                variant="secondary"
                className="border-danger text-danger"
                loading={busy === "cancelled"}
                onClick={() =>
                  void run("cancelled", () => setJobStatusAction(orgId, slug, jobId, "cancelled"))
                }
              >
                {t("jobs.action.confirmCancel")}
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
                {t("jobs.action.cancel")}
              </Button>
            )
          ) : null}
        </div>
      )}
    </section>
  );
}
