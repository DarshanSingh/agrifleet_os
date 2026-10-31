"use client";

import type { NavIcon as NavIconName } from "@agrifleet/domain";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "./nav-icon";

/** Serializable nav entry prepared on the server (already translated). */
export interface NavEntry {
  id: string;
  href: string;
  label: string;
  icon: NavIconName | "more";
  soon: boolean;
}

export interface NavGroupEntry {
  label: string | null;
  items: NavEntry[];
}

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** Desktop/tablet sidebar. */
export function SidebarNav({
  groups,
  soonLabel,
  ariaLabel,
}: {
  groups: NavGroupEntry[];
  soonLabel: string;
  ariaLabel: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={ariaLabel} className="flex flex-col gap-5">
      {groups.map((g, i) => (
        <div key={g.label ?? i}>
          {g.label ? (
            <p className="px-3 pb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
              {g.label}
            </p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={[
                      "flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-[15px] font-medium",
                      active ? "bg-brand-dark text-on-brand" : "text-ink hover:bg-canvas",
                    ].join(" ")}
                  >
                    <NavIcon name={item.icon} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.soon ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${active ? "bg-white/20 text-on-brand" : "bg-canvas text-ink-muted"}`}
                      >
                        {soonLabel}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Phone bottom bar: up to 5 slots, big targets, labels always visible. */
export function BottomNav({ items, ariaLabel }: { items: NavEntry[]; ariaLabel: string }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={ariaLabel}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.id} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold ${active ? "text-brand-dark" : "text-ink-muted"}`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-brand-tint" : ""}`}
                >
                  <NavIcon name={item.icon} />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
