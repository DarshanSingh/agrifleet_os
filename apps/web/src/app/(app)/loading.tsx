/** Skeleton shown while the signed-in page loads (slow networks). */
export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true">
      <div className="h-[65px] border-b border-line bg-surface" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <div className="h-8 w-64 animate-pulse rounded-md bg-line" />
        <div className="mt-3 h-5 w-48 animate-pulse rounded-md bg-line" />
        <div className="mt-8 h-32 animate-pulse rounded-[var(--radius-card)] bg-line" />
      </main>
    </div>
  );
}
