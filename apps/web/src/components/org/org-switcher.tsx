import type { Membership } from "@agrifleet/db";
import { ROLE_LABEL_KEYS } from "@agrifleet/domain";
import type { Translate } from "@agrifleet/i18n";
import Link from "next/link";
import { ONBOARDING_PATH, orgPath } from "@/lib/routes";

const MAX_ORGS = 5;

/**
 * Business switcher. A native <details> menu: works without JavaScript and
 * costs nothing to load on slow connections. Switching is just a link; the
 * proxy remembers the last business opened.
 */
export function OrgSwitcher({
  current,
  memberships,
  t,
}: {
  current: Membership;
  memberships: readonly Membership[];
  t: Translate;
}) {
  const others = memberships.filter((m) => m.organizationId !== current.organizationId);
  const ownedCount = memberships.filter((m) => m.role === "owner").length;

  return (
    <details className="group relative min-w-0">
      <summary
        className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-[var(--radius-control)] px-2 hover:bg-canvas [&::-webkit-details-marker]:hidden"
        aria-label={t("orgSwitcher.label")}
      >
        <span className="min-w-0 text-left leading-tight">
          <span className="block truncate font-semibold text-ink">{current.organizationName}</span>
          <span className="block truncate text-xs text-ink-muted">
            {t(ROLE_LABEL_KEYS[current.role])}
          </span>
        </span>
        <svg
          className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
          viewBox="0 0 20 20"
          aria-hidden="true"
        >
          <path
            d="M5 7.5 10 12.5 15 7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>

      <div className="absolute left-0 z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-lg">
        {others.length > 0 ? (
          <ul className="max-h-72 overflow-y-auto py-1">
            {others.map((m) => (
              <li key={m.organizationId}>
                <Link
                  href={orgPath(m.slug)}
                  className="flex min-h-12 items-center justify-between gap-3 px-4 hover:bg-canvas"
                >
                  <span className="truncate font-medium text-ink">{m.organizationName}</span>
                  <span className="shrink-0 text-xs text-ink-muted">
                    {t(ROLE_LABEL_KEYS[m.role])}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {ownedCount < MAX_ORGS ? (
          <Link
            href={`${ONBOARDING_PATH}?from=${encodeURIComponent(current.slug)}`}
            className="flex min-h-12 items-center gap-2 border-t border-line px-4 font-semibold text-brand-dark hover:bg-brand-tint"
          >
            <span aria-hidden="true">+</span> {t("orgSwitcher.create")}
          </Link>
        ) : null}
      </div>
    </details>
  );
}
