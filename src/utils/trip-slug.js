function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Mirrors travel-client's src/app/utils/trip-slug.util.ts — keep the two in sync. */
export function tripSlug(origin, destination, id) {
  const base = [slugify(origin), 'to', slugify(destination)].filter(Boolean).join('-');
  return base ? `${base}-${id}` : String(id);
}
