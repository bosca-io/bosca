import type { AttributeState } from '~/utils/editor/attribute'

type ParentAttribute = Pick<AttributeState, 'type' | 'list' | 'collections' | 'collection'>

/** Ids of every collection picked in the template's COLLECTION attributes. */
export function attributeParentIds(attributes: ReadonlyMap<string, ParentAttribute>): Set<string> {
  const ids = new Set<string>()
  for (const attribute of attributes.values()) {
    if (attribute.type !== 'COLLECTION') continue
    const picked = attribute.list ? attribute.collections : [attribute.collection]
    for (const collection of picked) {
      if (collection?.id) ids.add(collection.id)
    }
  }
  return ids
}

/** The picked ids that are parents already: the state a later edit is compared to. */
export function connectedParentIds(picked: ReadonlySet<string>, parentIds: Iterable<string>): Set<string> {
  return new Set([...parentIds].filter(id => picked.has(id)))
}

/**
 * The parents to add and remove so a collection matches what was changed in its
 * COLLECTION attributes since `connected` was captured.
 *
 * Deliberately not "make the parents equal the fields". Several templates'
 * fields match any parent of a broad type (e.g. Standard), so a parent a field
 * is not showing is not proof that somebody took it out: it may have been added
 * on the Parents tab, or from the parent's own Items tab. Only a parent the
 * field was showing, and no longer is, gets removed.
 */
export function diffAttributeParents(
  picked: ReadonlySet<string>,
  connected: ReadonlySet<string>,
  parentIds: Iterable<string>,
): { add: string[], remove: string[] } {
  const parents = new Set(parentIds)
  return {
    // One that was connected and is no longer a parent was removed on the
    // Parents tab; the field just has not caught up.
    add: [...picked].filter(id => !parents.has(id) && !connected.has(id)),
    remove: [...connected].filter(id => !picked.has(id) && parents.has(id)),
  }
}
