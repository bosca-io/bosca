/** Builds the URL slug Studio derives from a title or name. */
export function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * True when [slug] is one the server assigned to a new, untitled item: a
 * placeholder such as `new-document`, optionally followed by the number or
 * item id the server appends to keep it unique.
 */
export function isPlaceholderSlug(slug: string, placeholders: readonly string[], id: string): boolean {
  return placeholders.some((placeholder) => {
    if (!slug.startsWith(placeholder)) return false
    const suffix = slug.slice(placeholder.length)
    return suffix === '' || /^-?\d+$/.test(suffix) || suffix === id
  })
}

/**
 * True when [slug] is what generating from [name] produces, alone or with the
 * uniqueness suffix the server appends (epoch seconds, or the item id).
 *
 * Editors without a saved "manual slug" flag use this to tell a slug that has
 * followed the name so far from one somebody chose.
 */
export function isSlugGeneratedFrom(slug: string, name: string, id: string): boolean {
  const generated = generateSlug(name)
  if (!generated || !slug.startsWith(generated)) return false
  const suffix = slug.slice(generated.length)
  return suffix === '' || /^\d{10,}$/.test(suffix) || suffix === id
}

export interface AutoSlugInput {
  id: string
  /** The saved slug. */
  slug: string
  /** The title or name as it is being edited. */
  title: string
  /** The title or name as last saved. */
  savedTitle: string
  /** Somebody chose the slug; it no longer follows the title. */
  manual: boolean
  /** Published items keep their slug so their URL stays stable. */
  published: boolean
  /** A title whose generated slug has yet to be saved. */
  pendingTitle?: string
  /** Slugs the server assigns to a new, untitled item of this kind. */
  placeholders: readonly string[]
}

/**
 * Returns the slug an item should have: the one generated from its title while
 * the title is changing or the item still has its placeholder slug, otherwise
 * the saved slug.
 */
export function resolveAutoSlug(input: AutoSlugInput): string {
  const { slug, title, placeholders } = input
  if (!title || input.manual || input.published) return slug

  const generated = generateSlug(title)
  const shouldReplacePlaceholder = isPlaceholderSlug(slug, placeholders, input.id)
    && !placeholders.includes(generated)
  if (title !== input.savedTitle || title === input.pendingTitle || shouldReplacePlaceholder) {
    return generated || slug
  }
  return slug
}
