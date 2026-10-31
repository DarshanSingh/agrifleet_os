import type { ReactNode } from "react";

type Tone = "danger" | "success" | "info";

const TONES: Record<Tone, string> = {
  danger: "border-danger/30 bg-danger-tint text-danger",
  success: "border-success/30 bg-success-tint text-success",
  info: "border-line bg-surface text-ink",
};

/** Danger alerts interrupt screen readers (role=alert); others are polite (role=status). */
export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`rounded-[var(--radius-control)] border px-4 py-3 text-sm ${TONES[tone]}`}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      {children ? <div className={title ? "mt-1" : ""}>{children}</div> : null}
    </div>
  );
}
