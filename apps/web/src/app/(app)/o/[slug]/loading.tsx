/** Content skeleton while an organization page loads; the shell stays visible. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div>
        <div className="h-4 w-48 animate-pulse rounded bg-line" />
        <div className="mt-2 h-8 w-64 animate-pulse rounded bg-line" />
      </div>
      <div className="h-28 animate-pulse rounded-[var(--radius-card)] bg-line" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="h-56 animate-pulse rounded-[var(--radius-card)] bg-line" />
        <div className="h-56 animate-pulse rounded-[var(--radius-card)] bg-line" />
      </div>
    </div>
  );
}
