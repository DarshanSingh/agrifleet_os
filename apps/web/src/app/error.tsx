"use client";

import { Button } from "@/components/ui/button";

/**
 * Last-resort error screen. Bilingual because the failing render may be the one
 * that knew the user's language. Never shows error details to users.
 */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-6 text-center">
        <h1 className="text-xl font-bold text-ink">Something went wrong</h1>
        <p lang="hi" className="mt-1 text-ink-muted">
          कुछ गड़बड़ हो गई
        </p>
        <Button className="mt-6" onClick={reset}>
          Try again · <span lang="hi">फिर से कोशिश करें</span>
        </Button>
      </div>
    </main>
  );
}
