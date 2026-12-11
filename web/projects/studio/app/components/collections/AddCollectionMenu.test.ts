import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
// The real OverflowMenu: this test covers the menu integration (toggle slot,
// select event, v-model:open), not just the handler in isolation.
import OverflowMenu from '../../../../../packages/ui/src/components/OverflowMenu.vue'
import AddCollectionMenu from './AddCollectionMenu.vue'

const query = vi.fn()
const mutation = vi.fn()
const push = vi.fn()
const toastError = vi.fn()
const toastSuccess = vi.fn()

vi.stubGlobal('useGraphQL', () => ({ query, mutation }))
vi.stubGlobal('useRouter', () => ({ push }))
vi.stubGlobal('useToast', () => ({ error: toastError, success: toastSuccess }))

function templatesResponse(all: Array<{ defaultAttributes?: Record<string, unknown> | null; metadata: Record<string, unknown> | null }>) {
  return { content: { collections: { templates: { all } } } }
}

const stubs = {
  Icon: { template: '<i />' },
  Button: {
    template: '<button class="trigger" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
    props: ['icon', 'size', 'accent', 'primary', 'disabled'],
    emits: ['click'],
  },
}

function mountMenu(props: Record<string, unknown> = {}) {
  return mount(AddCollectionMenu, {
    props,
    global: {
      stubs,
      components: { OverflowMenu },
    },
  })
}

async function openMenu(props: Record<string, unknown> = {}) {
  const wrapper = mountMenu(props)
  await flushPromises()
  await wrapper.find('.trigger').trigger('click')
  return wrapper
}

function labels(wrapper: ReturnType<typeof mountMenu>) {
  return wrapper.findAll('.overflow-item').map(b => b.text())
}

beforeEach(() => {
  vi.clearAllMocks()
  query.mockResolvedValue(templatesResponse([
    { metadata: { id: 'tpl-standard', version: 3, name: 'Standard', attributes: null } },
    { metadata: null },
  ]))
  mutation.mockResolvedValue({ content: { collection: { add: { id: 'new-collection-id' } } } })
})

describe('AddCollectionMenu', () => {
  it('lists only the collection templates', async () => {
    const wrapper = await openMenu()
    expect(labels(wrapper)).toEqual(['Standard'])
  })

  it('lists templates in their saved order, then unordered ones A–Z', async () => {
    query.mockResolvedValue(templatesResponse([
      { metadata: { id: 'tpl-z', version: 1, name: 'Topic', attributes: null } },
      { metadata: { id: 'tpl-b', version: 1, name: 'Author', attributes: { sort: 1 } } },
      { metadata: { id: 'tpl-a', version: 1, name: 'Featured', attributes: {} } },
      { metadata: { id: 'tpl-s', version: 1, name: 'Standard', attributes: { sort: 0 } } },
    ]))
    const wrapper = await openMenu()
    expect(labels(wrapper)).toEqual(['Standard', 'Author', 'Featured', 'Topic'])
  })

  it('lists templates with no saved order the way the filter tabs do: most-used first', async () => {
    query.mockResolvedValue(templatesResponse([
      { defaultAttributes: { type: 'Author' }, metadata: { id: 'tpl-author', version: 1, name: 'Author', attributes: null } },
      // Matched to its tab by the type in its default attributes, not its name.
      { defaultAttributes: { type: 'Featured Collection' }, metadata: { id: 'tpl-featured', version: 1, name: 'Featured', attributes: null } },
      { defaultAttributes: { type: 'Home Page' }, metadata: { id: 'tpl-home', version: 1, name: 'Home Page', attributes: null } },
      { defaultAttributes: { type: 'Page' }, metadata: { id: 'tpl-page', version: 1, name: 'Page', attributes: null } },
      { defaultAttributes: null, metadata: { id: 'tpl-shorts', version: 1, name: 'Sermon Shorts Suite', attributes: null } },
      { defaultAttributes: { type: 'Standard' }, metadata: { id: 'tpl-standard', version: 1, name: 'Standard', attributes: null } },
      { defaultAttributes: { type: 'Topic' }, metadata: { id: 'tpl-topic', version: 1, name: 'Topic', attributes: null } },
    ]))
    const typeFacets = ['Standard', 'Author', 'Topic', 'Collection', 'Home Page', 'Featured Collection'].map(value => ({ value }))
    const wrapper = await openMenu({ typeFacets })
    // Templates with no collections yet (no tab) come last, A–Z.
    expect(labels(wrapper)).toEqual(['Standard', 'Author', 'Topic', 'Home Page', 'Featured', 'Page', 'Sermon Shorts Suite'])
  })

  it('leaves out templates whose filter tab is switched off', async () => {
    query.mockResolvedValue(templatesResponse([
      { metadata: { id: 'tpl-standard', version: 3, name: 'Standard', attributes: { sort: 1 } } },
      { metadata: { id: 'tpl-page', version: 1, name: 'Page', attributes: { 'sort': 0, 'tab.hidden': true } } },
      { metadata: { id: 'tpl-topic', version: 1, name: 'Topic', attributes: { 'tab.hidden': false } } },
    ]))
    const wrapper = await openMenu()
    expect(labels(wrapper)).toEqual(['Standard', 'Topic'])
  })

  it('offers nothing to create when every template is switched off', async () => {
    query.mockResolvedValue(templatesResponse([
      { metadata: { id: 'tpl-page', version: 1, name: 'Page', attributes: { 'tab.hidden': true } } },
    ]))
    const wrapper = await openMenu()
    const items = wrapper.findAll('.overflow-item')
    expect(items.map(b => b.text())).toEqual(['No templates available'])
    expect(items[0]!.attributes('disabled')).toBeDefined()
  })

  it('creates a standard collection from the selected template and opens it', async () => {
    const wrapper = await openMenu()
    await wrapper.find('.overflow-item').trigger('click')
    await flushPromises()

    expect(mutation).toHaveBeenCalledWith(expect.anything(), {
      collection: {
        name: 'New Collection',
        collectionType: 'STANDARD',
        templateMetadataId: 'tpl-standard',
        templateMetadataVersion: 3,
      },
    })
    expect(push).toHaveBeenCalledWith('/cms/collections/new-collection-id')
    expect(toastError).not.toHaveBeenCalled()
  })

  it('falls back to the collection types when the instance has no templates', async () => {
    query.mockResolvedValue(templatesResponse([]))
    const wrapper = await openMenu()
    expect(labels(wrapper)).toEqual(['Standard', 'Folder', 'Queue'])

    await wrapper.findAll('.overflow-item')[1]!.trigger('click')
    await flushPromises()

    expect(mutation).toHaveBeenCalledWith(expect.anything(), {
      collection: { name: 'New Folder', collectionType: 'FOLDER' },
    })
    expect(push).toHaveBeenCalledWith('/cms/collections/new-collection-id')
  })

  it('offers nothing to create when the templates cannot be loaded', async () => {
    query.mockRejectedValue(new Error('boom'))
    const wrapper = await openMenu()
    const items = wrapper.findAll('.overflow-item')
    expect(items.map(b => b.text())).toEqual(['Could not load templates'])
    expect(items[0]!.attributes('disabled')).toBeDefined()

    await items[0]!.trigger('click')
    await flushPromises()
    expect(mutation).not.toHaveBeenCalled()
  })

  it('opens via the open model for the command palette trigger', async () => {
    const wrapper = mountMenu({ open: true, 'onUpdate:open': () => {} })
    await flushPromises()
    expect(wrapper.findAll('.overflow-item').length).toBeGreaterThan(0)
  })

  it('shows an error toast and stays put when creation fails', async () => {
    mutation.mockRejectedValue(new Error('boom'))
    const wrapper = await openMenu()
    await wrapper.find('.overflow-item').trigger('click')
    await flushPromises()

    expect(toastError).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })
})
