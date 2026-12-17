interface MetadataSearchResult<T> {
  documents: Array<{ metadata: T | null }>
  estimatedHits: number
}

/**
 * Reads the items and total for a list page from a metadata search result.
 *
 * Deleting an item only marks it deleted; a background job then takes it out of
 * the search index. A search that runs in between still returns and counts it,
 * so it is left out of both here. The query must select `deleted`.
 */
export function listedMetadata<T extends { deleted: boolean }>(
  result: MetadataSearchResult<T> | null | undefined,
): { items: T[]; total: number } {
  const found = (result?.documents ?? []).map(d => d.metadata).filter((m): m is T => m != null)
  const items = found.filter(m => !m.deleted)
  return { items, total: Math.max(0, (result?.estimatedHits ?? 0) - (found.length - items.length)) }
}
