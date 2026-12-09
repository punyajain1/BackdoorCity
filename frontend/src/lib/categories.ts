const REMOVED_CATEGORY_PATTERNS = ["gym", "co-working", "co working"];

export function isRemovedCategory(name?: string | null): boolean {
  if (!name) return false;
  const normalized = name.trim().toLowerCase();
  return REMOVED_CATEGORY_PATTERNS.some(
    (pattern) => normalized === pattern || normalized.includes(pattern)
  );
}

export function filterVisibleCategories<T extends { name?: string | null }>(
  categories: T[]
): T[] {
  return categories.filter((c) => !isRemovedCategory(c?.name));
}
