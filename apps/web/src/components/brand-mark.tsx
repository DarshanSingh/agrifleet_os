/** AgriFleet mark: a field-row leaf inside a wheel. Original artwork. */
export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#075C42" />
      <circle cx="20" cy="20" r="11.5" fill="none" stroke="#00A86B" strokeWidth="3" />
      <path d="M20 28c0-7 2.8-11.6 8-13.5-.6 6.2-3.4 10.6-8 13.5Z" fill="#FFFFFF" />
      <path d="M20 28c0-5.2-2.2-8.6-6.4-10 .4 4.6 2.6 7.9 6.4 10Z" fill="#00A86B" />
    </svg>
  );
}

export function BrandLockup({ tagline }: { tagline?: string }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className="leading-tight">
        <p className="text-lg font-bold tracking-tight text-ink">AgriFleet OS</p>
        {tagline ? <p className="text-xs text-ink-muted">{tagline}</p> : null}
      </div>
    </div>
  );
}
