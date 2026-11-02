import type { CatalogItem, Job, Machine, Member } from "@agrifleet/db";
import { formatQuantity, jobStatusLabelKey, type JobStatus } from "@agrifleet/domain";
import type { Translate } from "@agrifleet/i18n";
import { unitLabel } from "@/lib/machines-view";

export const JOB_STATUS_STYLE: Record<JobStatus, string> = {
  booked: "bg-brand-tint text-brand-dark",
  in_progress: "bg-warning-tint text-ink",
  done: "bg-success-tint text-success",
  cancelled: "bg-canvas text-ink-muted line-through",
};

export const jobStatusLabel = (s: JobStatus, t: Translate) => t(jobStatusLabelKey(s));

export function quantityLabel(
  job: Job,
  units: readonly CatalogItem[],
  t: Translate,
): string | null {
  if (job.quantity === null) return null;
  return `${formatQuantity(job.quantity)} ${unitLabel(
    units.find((u) => u.id === job.unitId),
    t,
  )}`;
}

export function machineName(id: string, machines: readonly Machine[], t: Translate): string {
  return machines.find((m) => m.id === id)?.name ?? t("jobs.machineMissing");
}

export function operatorName(
  id: string | null,
  members: readonly Member[] | null,
  t: Translate,
): string {
  if (!id) return t("jobs.unassigned");
  const m = members?.find((x) => x.userId === id);
  if (!m) return t("jobs.unassigned");
  return m.isMe ? `${m.fullName} (${t("team.you")})` : m.fullName;
}

export const farmerLabel = (job: Job, t: Translate) => job.farmerName ?? t("common.notSet");
