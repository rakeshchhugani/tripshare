function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Builds a pretty, SEO-friendly trip path segment, e.g. "pune-to-goa-103". The numeric id is
 *  always the trailing segment so a bare "/trips/103" link still resolves via tripIdFromSlug(). */
export function tripSlug(origin: string, destination: string, id: number | string): string {
  const base = [slugify(origin), 'to', slugify(destination)].filter(Boolean).join('-');
  return base ? `${base}-${id}` : String(id);
}

/** Extracts the numeric trip id from a route param that may be a bare id ("103") or a
 *  slug ("pune-to-goa-103"). */
export function tripIdFromSlug(slug: string): string {
  const match = slug.match(/(\d+)$/);
  return match ? match[0] : slug;
}
