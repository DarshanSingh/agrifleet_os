import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 text-center">
        <h1 className="text-xl font-bold text-ink">Page not found</h1>
        <p lang="hi" className="mt-1 text-ink-muted">
          यह पेज नहीं मिला
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
        >
          Go home · <span lang="hi">&nbsp;होम पर जाएँ</span>
        </Link>
      </div>
    </main>
  );
}
