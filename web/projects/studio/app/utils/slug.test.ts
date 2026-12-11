import { describe, expect, it } from 'vitest'
import { generateSlug, isPlaceholderSlug, isSlugGeneratedFrom, resolveAutoSlug, type AutoSlugInput } from './slug'

describe('generateSlug', () => {
  it.each([
    ['My New Article!', 'my-new-article'],
    ['  Advent   Readings  ', 'advent-readings'],
    ['Romans 8 — Part 2', 'romans-8-part-2'],
    ['-- Hope --', 'hope'],
    ['!!!', ''],
  ])('turns %j into %j', (title, slug) => {
    expect(generateSlug(title)).toBe(slug)
  })
})

describe('isPlaceholderSlug', () => {
  const placeholders = ['new-collection', 'new-folder']

  it.each(['new-collection', 'new-collection-12', 'new-folder1795435590', 'new-collectioncol-1'])(
    'recognises %s',
    (slug) => {
      expect(isPlaceholderSlug(slug, placeholders, 'col-1')).toBe(true)
    },
  )

  it.each(['new-collection-of-hymns', 'new-queue', 'advent'])('rejects %s', (slug) => {
    expect(isPlaceholderSlug(slug, placeholders, 'col-1')).toBe(false)
  })
})

describe('isSlugGeneratedFrom', () => {
  it.each(['advent-readings', 'advent-readings1795435590', 'advent-readingscol-1'])(
    'recognises %s as generated from the name',
    (slug) => {
      expect(isSlugGeneratedFrom(slug, 'Advent Readings', 'col-1')).toBe(true)
    },
  )

  it.each(['advent', 'advent-readings-2026', 'advent-readings-2', 'christmas'])(
    'treats %s as a chosen slug',
    (slug) => {
      expect(isSlugGeneratedFrom(slug, 'Advent Readings', 'col-1')).toBe(false)
    },
  )

  it('never matches a name that generates no slug', () => {
    expect(isSlugGeneratedFrom('', '!!!', 'col-1')).toBe(false)
  })
})

describe('resolveAutoSlug', () => {
  const base: AutoSlugInput = {
    id: 'doc-1',
    slug: 'first-title',
    title: 'First Title',
    savedTitle: 'First Title',
    manual: false,
    published: false,
    placeholders: ['new-document'],
  }

  it('keeps the saved slug while the title is unchanged', () => {
    expect(resolveAutoSlug(base)).toBe('first-title')
  })

  it('follows the title as it is edited', () => {
    expect(resolveAutoSlug({ ...base, title: 'Second Title' })).toBe('second-title')
  })

  it('keeps the saved slug when the title generates none', () => {
    expect(resolveAutoSlug({ ...base, title: '!!!' })).toBe('first-title')
    expect(resolveAutoSlug({ ...base, title: '' })).toBe('first-title')
  })

  it('leaves a chosen slug alone', () => {
    expect(resolveAutoSlug({ ...base, title: 'Second Title', manual: true })).toBe('first-title')
  })

  it('leaves a published item alone', () => {
    expect(resolveAutoSlug({ ...base, title: 'Second Title', published: true })).toBe('first-title')
  })

  it('replaces a placeholder slug once the item has a title', () => {
    expect(resolveAutoSlug({ ...base, slug: 'new-document1795435590' })).toBe('first-title')
  })

  it('keeps a placeholder slug while the title is still a placeholder', () => {
    const untitled = { ...base, slug: 'new-document1795435590', title: 'New Document', savedTitle: 'New Document' }
    expect(resolveAutoSlug(untitled)).toBe('new-document1795435590')
  })

  it('keeps offering a generated slug that has yet to be saved', () => {
    const pending = { ...base, slug: 'previous-title', pendingTitle: 'First Title' }
    expect(resolveAutoSlug(pending)).toBe('first-title')
  })
})
