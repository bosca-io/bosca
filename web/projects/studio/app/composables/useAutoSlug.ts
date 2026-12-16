import { computed, ref, watch, type Ref } from 'vue'
import type * as Y from 'yjs'
import type { YMapEvent } from 'yjs'
import { getYDocSlugs } from '~/utils/editor/ydoc'
import { isPlaceholderSlug, isSlugGeneratedFrom, resolveAutoSlug } from '~/utils/slug'

export interface AutoSlugItem {
  id: string
  /** The saved slug. */
  slug: string
  /** The title as it is being edited. */
  title: string
  /** The title as last saved. */
  savedTitle: string
  published: boolean
}

interface AutoSlugOptions {
  ydoc: Ref<Y.Doc | null | undefined>
  /** The item being edited, or null when its slug should be left alone. */
  item: () => AutoSlugItem | null
  /** Slugs the server assigns to a new, untitled item of this kind. */
  placeholders: readonly string[]
  /** Saves the slug and returns it as stored. */
  persist: (slug: string) => Promise<string>
  /** Called when another collaborator saves a slug. */
  onRemoteSave?: () => void
}

/**
 * Keeps the slug of a collaboratively edited item following its title until
 * the item is published or somebody chooses a slug.
 *
 * The item's Yjs document carries the bookkeeping, so every collaborator sees
 * the same slug: `manual-slug` once one is chosen, and `pending-title` while a
 * generated slug has yet to be saved.
 */
export function useAutoSlug(options: AutoSlugOptions) {
  const hasManualSlug = ref(false)
  const pendingTitle = ref<string>()

  watch(options.ydoc, (doc, _, onCleanup) => {
    if (!doc) return
    const slugs = getYDocSlugs(doc)
    const update = (event?: YMapEvent<string>) => {
      hasManualSlug.value = slugs.get('manual-slug') === 'true'
      pendingTitle.value = slugs.get('pending-title')
      if (event && !event.transaction.local && event.keysChanged.has('saved-slug')) {
        options.onRemoteSave?.()
      }
    }
    update()
    slugs.observe(update)
    onCleanup(() => slugs.unobserve(update))
  }, { immediate: true })

  /** The slug to show and save: generated from the title, or the saved one. */
  const currentSlug = computed(() => {
    const item = options.item()
    if (!item) return ''
    // Copies can arrive with a chosen slug before the collaborative editor has opened.
    const hasCustomSlug = !!item.slug && !pendingTitle.value
      && !isPlaceholderSlug(item.slug, options.placeholders, item.id)
      && !isSlugGeneratedFrom(item.slug, item.savedTitle, item.id)
    return resolveAutoSlug({
      ...item,
      manual: hasManualSlug.value || hasCustomSlug,
      pendingTitle: pendingTitle.value,
      placeholders: options.placeholders,
    })
  })

  /**
   * Call before a save's first write. Returns the step that saves the slug,
   * to run once the title has been saved.
   *
   * The generated slug is marked pending first, so it is still offered after a
   * reload if a write fails once the title has been saved.
   */
  function prepareSave(enabled = true): () => Promise<void> {
    const item = options.item()
    const doc = options.ydoc.value
    const slugs = doc ? getYDocSlugs(doc) : null
    const slug = currentSlug.value
    const title = item?.title ?? ''
    const shouldSave = enabled && !!item && !!slug && slug !== item.slug
    if (shouldSave) slugs?.set('pending-title', title)

    return async () => {
      if (shouldSave && slugs?.get('manual-slug') !== 'true') {
        const saved = await options.persist(slug)
        slugs?.set('saved-slug', saved)
      }
      if (slugs?.get('pending-title') === title) slugs.delete('pending-title')
    }
  }

  /** Records a slug somebody chose, so it stops following the title. */
  function markManual(savedSlug: string) {
    const doc = options.ydoc.value
    if (!doc) return
    doc.transact(() => {
      const slugs = getYDocSlugs(doc)
      slugs.set('manual-slug', 'true')
      slugs.set('saved-slug', savedSlug)
      slugs.delete('pending-title')
    })
  }

  return { currentSlug, prepareSave, markManual }
}
