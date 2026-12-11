import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
// The real OverflowMenu: this test covers the menu integration (toggle slot,
// select event, v-model:open), not just the handler in isolation.
import OverflowMenu from '../../../../../packages/ui/src/components/OverflowMenu.vue'
import { getEditorRoute } from '../../utils/getEditorRoute'
import AddGuideMenu from './AddGuideMenu.vue'

const query = vi.fn()
const mutation = vi.fn()
const push = vi.fn()
const toastError = vi.fn()

vi.stubGlobal('useGraphQL', () => ({ query, mutation }))
vi.stubGlobal('useRouter', () => ({ push }))
vi.stubGlobal('useToast', () => ({ error: toastError }))
vi.stubGlobal('getEditorRoute', getEditorRoute)

const templatesResponse = {
  content: {
    guideTemplates: {
      all: [
        { metadata: { id: 'tpl-devotional', version: 2, name: 'Devotional' } },
        { metadata: null },
      ],
    },
  },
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
  return mount(AddGuideMenu, {
    props,
    global: {
      stubs,
      components: { OverflowMenu },
    },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  query.mockResolvedValue(templatesResponse)
})

describe('AddGuideMenu', () => {
  it('lists guide templates', async () => {
    const wrapper = mountMenu()
    await flushPromises()
    await wrapper.find('.trigger').trigger('click')
    const labels = wrapper.findAll('.overflow-item').map(b => b.text())
    expect(labels).toEqual(['Devotional'])
  })

  it('lists guide templates in their saved order, then unordered ones A–Z', async () => {
    query.mockResolvedValue({
      content: {
        guideTemplates: {
          all: [
            { metadata: { id: 'tpl-z', version: 1, name: 'Zeta', attributes: null } },
            { metadata: { id: 'tpl-daily', version: 1, name: 'Daily Guide', attributes: { sort: 1 } } },
            { metadata: { id: 'tpl-a', version: 1, name: 'Alpha', attributes: {} } },
            { metadata: { id: 'tpl-study', version: 1, name: 'Study Guide', attributes: { sort: 0 } } },
          ],
        },
      },
    })
    const wrapper = mountMenu()
    await flushPromises()
    await wrapper.find('.trigger').trigger('click')
    const labels = wrapper.findAll('.overflow-item').map(b => b.text())
    expect(labels).toEqual(['Study Guide', 'Daily Guide', 'Alpha', 'Zeta'])
  })

  it('follows the filter tabs: most-used first with no saved order, hidden templates left out', async () => {
    const tpl = (name: string, attributes: Record<string, unknown> | null = null, type: string | null = name) => ({
      defaultAttributes: type ? { type } : null,
      metadata: { id: `tpl-${name}`, version: 1, name, attributes },
    })
    query.mockResolvedValue({
      content: {
        guideTemplates: {
          all: [
            tpl('Class'),
            // Matched to its tab by the type in its default attributes.
            tpl('Daily', null, 'Devotional'),
            tpl('Unused', null, null),
            tpl('Reading Plan', { 'tab.hidden': true }),
            tpl('Study'),
          ],
        },
      },
    })
    const typeFacets = ['Devotional', 'Reading Plan', 'Study', 'Class'].map(value => ({ value }))
    const wrapper = mountMenu({ typeFacets })
    await flushPromises()
    await wrapper.find('.trigger').trigger('click')
    const labels = wrapper.findAll('.overflow-item').map(b => b.text())
    expect(labels).toEqual(['Daily', 'Study', 'Class', 'Unused'])
  })

  it('does not create from a template whose filter tab is switched off', async () => {
    query.mockResolvedValue({
      content: {
        guideTemplates: {
          all: [{ defaultAttributes: null, metadata: { id: 'tpl-hidden', version: 1, name: 'Hidden', attributes: { 'tab.hidden': true } } }],
        },
      },
    })
    const wrapper = mountMenu()
    await flushPromises()
    await wrapper.find('.trigger').trigger('click')
    const items = wrapper.findAll('.overflow-item')
    expect(items.map(b => b.text())).toEqual(['No templates available'])
    expect(items[0]!.attributes('disabled')).toBeDefined()
  })

  it('creates a guide from the selected template and navigates to the guide editor', async () => {
    mutation.mockResolvedValue({ content: { metadata: { addGuide: { id: 'new-guide-id' } } } })
    const wrapper = mountMenu()
    await flushPromises()

    await wrapper.find('.trigger').trigger('click')
    await wrapper.find('.overflow-item').trigger('click')
    await flushPromises()

    expect(mutation).toHaveBeenCalledWith(expect.anything(), {
      templateId: 'tpl-devotional',
      templateVersion: 2,
    })
    expect(push).toHaveBeenCalledWith('/cms/guides/new-guide-id')
    expect(toastError).not.toHaveBeenCalled()
  })

  it('opens via the open model for the command palette trigger', async () => {
    const wrapper = mountMenu({ open: true, 'onUpdate:open': () => {} })
    await flushPromises()
    expect(wrapper.findAll('.overflow-item').length).toBeGreaterThan(0)
  })

  it('shows an error toast and stays put when creation fails', async () => {
    mutation.mockRejectedValue(new Error('boom'))
    const wrapper = mountMenu()
    await flushPromises()

    await wrapper.find('.trigger').trigger('click')
    await wrapper.find('.overflow-item').trigger('click')
    await flushPromises()

    expect(toastError).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })
})
