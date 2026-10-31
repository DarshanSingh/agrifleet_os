import type { InputHTMLAttributes } from "react";

export interface Choice {
  value: string;
  label: string;
  lang?: string;
}

/**
 * Large tappable radio options (48px+), easier than a dropdown for people with
 * basic smartphone skills. Works without JavaScript.
 */
export function ChoiceCards({
  legend,
  choices,
  error,
  columns = 2,
  inputProps,
}: {
  legend: string;
  choices: readonly Choice[];
  error?: string | undefined;
  columns?: 2 | 3;
  inputProps: InputHTMLAttributes<HTMLInputElement>;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-semibold text-ink">{legend}</legend>
      <div className={`grid gap-3 ${columns === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
        {choices.map((c) => (
          <label
            key={c.value}
            lang={c.lang}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 text-base has-[:checked]:border-brand-dark has-[:checked]:bg-brand-tint"
          >
            <input
              type="radio"
              value={c.value}
              className="size-4 accent-brand-dark"
              {...inputProps}
            />
            {c.label}
          </label>
        ))}
      </div>
      {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
    </fieldset>
  );
}
