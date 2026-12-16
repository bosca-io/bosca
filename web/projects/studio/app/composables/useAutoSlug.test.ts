import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, shallowRef } from 'vue'
import * as Y from 'yjs'
import { getYDocSlugs } from '~/utils/editor/ydoc'
import { useAutoSlug, type AutoSlugItem } from './useAutoSlug'

let ydoc: Y.Doc
let item: AutoSlugItem
let title: ReturnType<typeof ref<string>>
let failure: string | undefined
const persist = vi.fn(async (slug: string) => {
  if (failure) throw new Error(failure)
  item.slug = slug
  return slug
})
const onRemoteSave = vi.fn()

function setup() {
  return useAutoSlug({
    ydoc: shallowRef(ydoc),
    item: () => ({ ...item, title: title.value ?? '' }),
    placeholders: ['new-guide'],
    persist,
    onRemoteSave,
  })
}

/** Stands in for the title write that happens between prepareSave and its step. */
function saveTitle() {
  item.savedTitle = title.value ?? ''
}

beforeEach(() => {
  ydoc = new Y.Doc()
  item = { id: 'guide-1', slug: 'new-guide1795435590', title: '', savedTitle: 'New Guide', published: false }
  title = ref('New Guide')
  failure = undefined
  persist.mockClear()
  onRemoteSave.mockClear()
})

describe('useAutoSlug', () => {
  it('saves the slug generated from the title once the title is saved', async () => {
    const slug = setup()
    expect(slug.currentSlug.value).toBe('new-guide1795435590')

    title.value = 'Advent Reading Plan'
    expect(slug.currentSlug.value).toBe('advent-reading-plan')

    const saveSlug = slug.prepareSave()
    expect(persist).not.toHaveBeenCalled()
    saveTitle()
    await saveSlug()

    expect(persist).toHaveBeenCalledWith('advent-reading-plan')
    expect(getYDocSlugs(ydoc).get('saved-slug')).toBe('advent-reading-plan')
    expect(getYDocSlugs(ydoc).has('pending-title')).toBe(false)
    expect(slug.currentSlug.value).toBe('advent-reading-plan')
  })

  it('writes nothing when the slug is already right', async () => {
    item = { ...item, slug: 'advent', savedTitle: 'Advent' }
    title.value = 'Advent'
    const slug = setup()
    await slug.prepareSave()()
    expect(persist).not.toHaveBeenCalled()
  })

  it('writes nothing for a save that is told to leave the slug', async () => {
    const slug = setup()
    title.value = 'Advent Reading Plan'
    await slug.prepareSave(false)()
    expect(persist).not.toHaveBeenCalled()
    expect(getYDocSlugs(ydoc).has('pending-title')).toBe(false)
  })

  it('keeps a rejected slug pending so the next save retries it', async () => {
    const slug = setup()
    title.value = 'Advent Reading Plan'
    failure = 'Slug already exists'

    const saveSlug = slug.prepareSave()
    saveTitle()
    await expect(saveSlug()).rejects.toThrow('Slug already exists')

    // The title is saved and the slug is not, yet the generated slug is still offered.
    expect(item.slug).toBe('new-guide1795435590')
    expect(getYDocSlugs(ydoc).get('pending-title')).toBe('Advent Reading Plan')
    expect(slug.currentSlug.value).toBe('advent-reading-plan')

    failure = undefined
    await slug.prepareSave()()
    expect(item.slug).toBe('advent-reading-plan')
    expect(getYDocSlugs(ydoc).has('pending-title')).toBe(false)
  })

  it('stops following the title once a slug is chosen', async () => {
    item = { ...item, slug: 'advent', savedTitle: 'Advent Reading Plan' }
    title.value = 'Advent Reading Plan'
    const slug = setup()
    slug.markManual('advent')

    title.value = 'Christmas Reading Plan'
    expect(slug.currentSlug.value).toBe('advent')
    await slug.prepareSave()()
    expect(persist).not.toHaveBeenCalled()
  })

  it('preserves a custom slug when the copy has no collaboration state yet', async () => {
    item = { ...item, slug: 'chosen-url', savedTitle: 'Copy of Advent' }
    title.value = 'New Title'
    const slug = setup()

    expect(slug.currentSlug.value).toBe('chosen-url')
    await slug.prepareSave()()
    expect(persist).not.toHaveBeenCalled()
  })

  it('leaves the slug alone when there is no item to manage', async () => {
    const slug = useAutoSlug({ ydoc: shallowRef(ydoc), item: () => null, placeholders: [], persist })
    expect(slug.currentSlug.value).toBe('')
    await slug.prepareSave()()
    expect(persist).not.toHaveBeenCalled()
  })

  it('reports a slug saved by another collaborator', () => {
    setup()
    const remote = new Y.Doc()
    getYDocSlugs(remote).set('saved-slug', 'advent-reading-plan')
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(remote))
    expect(onRemoteSave).toHaveBeenCalledTimes(1)

    getYDocSlugs(ydoc).set('saved-slug', 'local-change')
    expect(onRemoteSave).toHaveBeenCalledTimes(1)
  })
})
