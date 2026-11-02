"use client";

import { useId, useState, type InputHTMLAttributes, type Ref } from "react";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  hint?: string | undefined;
  /** Already-translated error text. */
  error?: string | undefined;
  ref?: Ref<HTMLInputElement>;
  /** Adds a show/hide toggle for password inputs. */
  revealLabels?: { show: string; hide: string };
}

const INPUT =
  "h-12 w-full rounded-[var(--radius-control)] border bg-surface px-3.5 text-base text-ink " +
  "placeholder:text-ink-muted/70 focus:border-brand-dark focus:outline-none " +
  "focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand";

export function TextField({
  label,
  hint,
  error,
  ref,
  revealLabels,
  type,
  className,
  ...props
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const [revealed, setRevealed] = useState(false);
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          ref={ref}
          type={revealLabels && revealed ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`${INPUT} ${error ? "border-danger" : "border-line-strong"} ${revealLabels ? "pr-24" : ""}`}
          {...props}
        />
        {revealLabels ? (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-pressed={revealed}
            className="absolute inset-y-1 right-1 rounded-md px-3 text-sm font-semibold text-brand-dark hover:bg-brand-tint"
          >
            {revealed ? revealLabels.hide : revealLabels.show}
          </button>
        ) : null}
      </div>
      {hint && !error ? (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
