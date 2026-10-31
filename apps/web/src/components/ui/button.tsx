import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Spinner } from "./spinner";

type Variant = "primary" | "secondary" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-dark text-on-brand hover:bg-brand-darker active:bg-brand-darker",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-canvas",
  ghost: "text-brand-dark hover:bg-brand-tint",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** Shows a spinner, sets aria-busy and blocks repeat taps. */
  loading?: boolean;
  /** Text shown while loading, e.g. "Signing in…". */
  loadingText?: ReactNode;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  loading = false,
  loadingText,
  fullWidth = false,
  className = "",
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={[
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] px-5",
        "text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-70",
        VARIANTS[variant],
        fullWidth ? "w-full" : "",
        className,
      ].join(" ")}
      {...props}
    >
      {loading ? <Spinner /> : null}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}
