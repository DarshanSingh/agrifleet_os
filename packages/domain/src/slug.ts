/**
 * Mirror of private.slugify() (migration 0003), used to PREVIEW the web address
 * while the user types. The database generates the real slug.
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
}

/** The slug create_organization() would try first for this name (before clash suffixes). */
export function previewOrgSlug(name: string): string {
  const base = slugify(name);
  return base.length < 3 ? "org" : base;
}
