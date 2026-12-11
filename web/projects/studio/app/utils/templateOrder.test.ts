import { describe, it, expect } from 'vitest'
import { compareTemplatesByOrder, facetsWithTemplate, hiddenTabTypes, isTemplateTabHidden, sortFacetsByTemplateOrder, templateOrderByType, templateSortValue, templatesInTabOrder, templateTypes } from './templateOrder'

const t = (name: string, sort?: unknown) => ({
  name,
  attributes: sort === undefined ? null : { sort },
})

describe('templateSortValue', () => {
  it('reads a numeric sort attribute', () => {
    expect(templateSortValue(t('A', 3))).toBe(3)
    expect(templateSortValue(t('A', 0))).toBe(0)
  })

  it('treats missing or non-numeric values as unordered', () => {
    expect(templateSortValue(t('A'))).toBeNull()
    expect(templateSortValue(t('A', '2'))).toBeNull()
    expect(templateSortValue({ name: 'A', attributes: {} })).toBeNull()
  })
})

describe('compareTemplatesByOrder', () => {
  it('puts ordered templates first by position, then the rest A–Z', () => {
    const sorted = [t('Zeta'), t('Article', 1), t('Alpha'), t('Talk', 0), t('Video', 2)]
      .sort(compareTemplatesByOrder)
      .map(x => x.name)
    expect(sorted).toEqual(['Talk', 'Article', 'Video', 'Alpha', 'Zeta'])
  })

  it('breaks equal positions by name', () => {
    const sorted = [t('B', 1), t('A', 1)].sort(compareTemplatesByOrder).map(x => x.name)
    expect(sorted).toEqual(['A', 'B'])
  })

  it('falls back to A–Z when nothing is ordered', () => {
    const sorted = [t('Video'), t('Article'), t('Talk')].sort(compareTemplatesByOrder).map(x => x.name)
    expect(sorted).toEqual(['Article', 'Talk', 'Video'])
  })
})

describe('templateOrderByType', () => {
  it('keys positions by default type and by name, keeping the highest-placed', () => {
    const order = templateOrderByType([
      { name: 'Pages', attributes: { sort: 3 }, defaultAttributes: { type: 'Standalone Page' } },
      { name: 'Standalone Page', attributes: { sort: 14 }, defaultAttributes: { type: 'Standalone Page' } },
      { name: 'Daily Guide', attributes: { sort: 3 }, defaultAttributes: null },
      { name: 'Unordered', attributes: null, defaultAttributes: { type: 'Unordered' } },
    ])
    expect(order.get('Standalone Page')).toBe(3)
    expect(order.get('Pages')).toBe(3)
    expect(order.get('Daily Guide')).toBe(3)
    expect(order.has('Unordered')).toBe(false)
  })
})

describe('sortFacetsByTemplateOrder', () => {
  it('puts matched facets first by position and keeps the rest in their incoming order', () => {
    const facets = [
      { value: 'Study', count: 40 },
      { value: 'Talk', count: 30 },
      { value: 'Other', count: 20 },
      { value: 'Article', count: 10 },
      { value: 'Misc', count: 5 },
    ]
    const order = new Map([['Article', 0], ['Talk', 1]])
    expect(sortFacetsByTemplateOrder(facets, order).map(f => f.value)).toEqual(['Article', 'Talk', 'Study', 'Other', 'Misc'])
  })
})

describe('templateTypes', () => {
  it('collects each template\'s default type and its name, ordered or not', () => {
    const types = templateTypes([
      { name: 'Featured', attributes: null, defaultAttributes: { type: 'Featured Collection' } },
      { name: 'Author', attributes: { sort: 1 }, defaultAttributes: { type: 'Author' } },
      { name: 'Sermon Shorts Suite', attributes: null, defaultAttributes: null },
      { name: 'Untyped', attributes: null, defaultAttributes: { type: 7 } },
    ])
    expect([...types].sort()).toEqual(['Author', 'Featured', 'Featured Collection', 'Sermon Shorts Suite', 'Untyped'])
  })
})

describe('facetsWithTemplate', () => {
  it('keeps only the facets a template stands behind, in their incoming order', () => {
    const facets = [
      { value: 'Standard', count: 184 },
      { value: 'Author', count: 151 },
      { value: 'Collection', count: 11 },
      { value: 'Home Page', count: 6 },
    ]
    const types = new Set(['Author', 'Home Page', 'Standard', 'Topic'])
    expect(facetsWithTemplate(facets, types).map(f => f.value)).toEqual(['Standard', 'Author', 'Home Page'])
  })
})

describe('isTemplateTabHidden', () => {
  it('is hidden only when the attribute is exactly true', () => {
    expect(isTemplateTabHidden({ name: 'A', attributes: { 'tab.hidden': true } })).toBe(true)
    expect(isTemplateTabHidden({ name: 'A', attributes: { 'tab.hidden': false } })).toBe(false)
    expect(isTemplateTabHidden({ name: 'A', attributes: { 'tab.hidden': 'true' } })).toBe(false)
    expect(isTemplateTabHidden({ name: 'A', attributes: { sort: 1 } })).toBe(false)
    expect(isTemplateTabHidden({ name: 'A', attributes: null })).toBe(false)
  })
})

describe('hiddenTabTypes', () => {
  it('hides a hidden template\'s default type and name', () => {
    const hidden = hiddenTabTypes([
      { name: 'Featured', attributes: { 'tab.hidden': true }, defaultAttributes: { type: 'Featured Collection' } },
      { name: 'Author', attributes: null, defaultAttributes: { type: 'Author' } },
    ])
    expect([...hidden].sort()).toEqual(['Featured', 'Featured Collection'])
  })

  it('keeps a shared type visible while any of its templates is shown', () => {
    const hidden = hiddenTabTypes([
      { name: 'Pages', attributes: { 'tab.hidden': true }, defaultAttributes: { type: 'Standalone Page' } },
      { name: 'Standalone Page', attributes: { sort: 2 }, defaultAttributes: { type: 'Standalone Page' } },
    ])
    expect([...hidden]).toEqual(['Pages'])
  })

  it('hides nothing when no template is switched off', () => {
    expect(hiddenTabTypes([{ name: 'Talk', attributes: { sort: 0 }, defaultAttributes: { type: 'Talk' } }]).size).toBe(0)
  })
})

describe('templatesInTabOrder', () => {
  const tpl = (name: string, attributes: Record<string, unknown> | null = null, type: string | null = name) => ({
    name,
    attributes,
    defaultAttributes: type ? { type } : null,
  })
  const facets = ['Standard', 'Author', 'Topic', 'Featured Collection'].map(value => ({ value }))
  const names = (templates: Array<{ name: string }>) => templates.map(x => x.name)

  it('orders unordered templates by how much their type is used, then A–Z', () => {
    const sorted = templatesInTabOrder(
      [tpl('Author'), tpl('Featured', null, 'Featured Collection'), tpl('Page'), tpl('Empty', null, null), tpl('Standard'), tpl('Topic')],
      facets,
    )
    expect(names(sorted)).toEqual(['Standard', 'Author', 'Topic', 'Featured', 'Empty', 'Page'])
  })

  it('puts templates with a saved position first, whatever their usage', () => {
    const sorted = templatesInTabOrder(
      [tpl('Standard'), tpl('Author'), tpl('Topic', { sort: 0 }), tpl('Page', { sort: 1 })],
      facets,
    )
    expect(names(sorted)).toEqual(['Topic', 'Page', 'Standard', 'Author'])
  })

  it('matches a template to its usage by name when it has no default type', () => {
    expect(names(templatesInTabOrder([tpl('Topic', null, null), tpl('Author', null, null)], facets))).toEqual(['Author', 'Topic'])
  })

  it('leaves out templates whose filter tab is switched off', () => {
    const sorted = templatesInTabOrder(
      [tpl('Standard', { 'tab.hidden': true }), tpl('Author'), tpl('Topic', { 'sort': 0, 'tab.hidden': true })],
      facets,
    )
    expect(names(sorted)).toEqual(['Author'])
  })

  it('falls back to A–Z with no usage to go on, and does not reorder its input', () => {
    const input = [tpl('Topic'), tpl('Author')]
    expect(names(templatesInTabOrder(input, []))).toEqual(['Author', 'Topic'])
    expect(names(input)).toEqual(['Topic', 'Author'])
  })
})
