import { describe, expect, it } from 'vitest'
import { listedMetadata } from './searchResults'

const item = (id: string, deleted = false) => ({ metadata: { id, deleted } })

describe('listedMetadata', () => {
  it('leaves out and does not count an item deleted but still in the search index', () => {
    const { items, total } = listedMetadata({ documents: [item('a'), item('b', true), item('c')], estimatedHits: 40 })
    expect(items.map(i => i.id)).toEqual(['a', 'c'])
    expect(total).toBe(39)
  })

  it('keeps the full total once the index has dropped the item', () => {
    const { items, total } = listedMetadata({ documents: [item('a'), item('c')], estimatedHits: 39 })
    expect(items).toHaveLength(2)
    expect(total).toBe(39)
  })

  it('skips documents whose metadata is missing without changing the total', () => {
    const { items, total } = listedMetadata({ documents: [{ metadata: null }, item('a')], estimatedHits: 2 })
    expect(items.map(i => i.id)).toEqual(['a'])
    expect(total).toBe(2)
  })

  it('is empty while the search is loading', () => {
    expect(listedMetadata(null)).toEqual({ items: [], total: 0 })
    expect(listedMetadata(undefined)).toEqual({ items: [], total: 0 })
  })
})
