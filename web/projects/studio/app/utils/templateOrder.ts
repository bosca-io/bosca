/**
 * Template attribute holding a template's position, set by dragging rows on
 * Settings → Templates. Same name collections use for drag-and-drop order.
 */
export const TEMPLATE_SORT_ATTRIBUTE = 'sort'

interface OrderableTemplate {
  name: string
  attributes?: Record<string, unknown> | null
}

/** The template's saved position, or null when it has never been ordered. */
export function templateSortValue(template: OrderableTemplate): number | null {
  const value = template.attributes?.[TEMPLATE_SORT_ATTRIBUTE]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/**
 * Ordered templates first, by their saved position. Templates without one
 * (e.g. newly created) follow, A–Z. Name breaks ties.
 */
export function compareTemplatesByOrder(a: OrderableTemplate, b: OrderableTemplate): number {
  const as = templateSortValue(a)
  const bs = templateSortValue(b)
  if (as !== null && bs !== null && as !== bs) return as - bs
  if (as !== null && bs === null) return -1
  if (as === null && bs !== null) return 1
  return a.name.localeCompare(b.name)
}

interface TypedTemplate extends OrderableTemplate {
  defaultAttributes?: Record<string, unknown> | null
}

/**
 * Maps each document `type` to its template's saved position, so lists keyed
 * by type (e.g. the Documents and Guides filter tabs) can follow the order set
 * on Settings → Templates. A template is matched by the `type` in its default
 * attributes and by its name. When several templates share a key, the
 * highest-placed one wins.
 */
export function templateOrderByType(templates: TypedTemplate[]): Map<string, number> {
  const order = new Map<string, number>()
  for (const template of templates) {
    const position = templateSortValue(template)
    if (position === null) continue
    const type = template.defaultAttributes?.type
    for (const key of [typeof type === 'string' ? type : null, template.name]) {
      if (!key) continue
      const current = order.get(key)
      if (current === undefined || position < current) order.set(key, position)
    }
  }
  return order
}

/**
 * Type facets ordered by template position. Facets with no matching template
 * keep their incoming order (most-used first) and follow the ordered ones.
 */
export function sortFacetsByTemplateOrder<T extends { value: string }>(facets: T[], order: Map<string, number>): T[] {
  return [...facets].sort((a, b) => {
    const ap = order.get(a.value)
    const bp = order.get(b.value)
    if (ap !== undefined && bp !== undefined) return ap - bp
    if (ap !== undefined) return -1
    if (bp !== undefined) return 1
    return 0
  })
}

/**
 * Every `type` value that belongs to a template: the `type` in its default
 * attributes and its name, the same match templateOrderByType uses. Lists
 * keyed by type (e.g. the Collections filter tabs) use it to leave out types
 * that have no template behind them.
 */
export function templateTypes(templates: TypedTemplate[]): Set<string> {
  const types = new Set<string>()
  for (const template of templates) {
    const type = template.defaultAttributes?.type
    if (typeof type === 'string' && type) types.add(type)
    if (template.name) types.add(template.name)
  }
  return types
}

/** The facets whose type belongs to a template, in their incoming order. */
export function facetsWithTemplate<T extends { value: string }>(facets: T[], types: Set<string>): T[] {
  return facets.filter(f => types.has(f.value))
}

/**
 * Template attribute that keeps a template's type out of the filter tabs on
 * the Documents, Guides and Collections lists. Set by the Filter Tab switch on
 * Settings → Templates; a template without it is shown.
 */
export const TEMPLATE_TAB_HIDDEN_ATTRIBUTE = 'tab.hidden'

/** Whether the template's filter tab has been switched off. */
export function isTemplateTabHidden(template: OrderableTemplate): boolean {
  return template.attributes?.[TEMPLATE_TAB_HIDDEN_ATTRIBUTE] === true
}

/**
 * The types whose filter tab is switched off. A type shared by several
 * templates keeps its tab while any one of them is still shown.
 */
export function hiddenTabTypes(templates: TypedTemplate[]): Set<string> {
  const hidden = templateTypes(templates.filter(isTemplateTabHidden))
  for (const type of templateTypes(templates.filter(t => !isTemplateTabHidden(t)))) hidden.delete(type)
  return hidden
}
