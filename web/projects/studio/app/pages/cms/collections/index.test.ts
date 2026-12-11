import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { getOperationAST, type DocumentNode } from 'graphql'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import CollectionsIndex from './index.vue'

const mockQuery = vi.fn()

vi.stubGlobal('useCurrentSubsystem', () => ({ accent: ref('#5ec5ff') }))
vi.stubGlobal('useCreateFromQuery', vi.fn())
vi.stubGlobal('useCollectionBulkActions', () => ({
  selectedCount: ref(0),
  isSelected: () => false,
  allOnPageSelected: () => false,
  someOnPageSelected: () => false,
  toggleSelect: vi.fn(),
  toggleSelectAll: vi.fn(),
}))
vi.stubGlobal('useGraphQL', () => ({
  query: mockQuery,
  mutation: vi.fn(),
  useAsyncQuery: () => ({
    data: ref({ search: { search: { documents: [], estimatedHits: 0 } } }),
    status: ref('success'),
    refresh: vi.fn(),
  }),
}))

// Most-used first, the order the search index returns them in.
const facets = [
  { field: 'type', value: 'Standard', count: 185 },
  { field: 'type', value: 'Author', count: 151 },
  { field: 'type', value: 'Topic', count: 26 },
  { field: 'type', value: 'Collection', count: 11 },
  { field: 'type', value: 'Featured Collection', count: 3 },
]

let templates: Array<{ defaultAttributes: Record<string, unknown> | null; metadata: { name: string; attributes: Record<string, unknown> | null } | null }> = []

function operationName(doc: DocumentNode): string {
  return getOperationAST(doc)?.name?.value ?? ''
}

const stubs = {
  PageShell: { template: '<div><slot name="header" /><slot /></div>' },
  PageHeader: {
    template: '<div><span v-for="t in tabs" :key="t" class="tab">{{ t }}</span><slot name="actions" /></div>',
    props: ['tabs', 'activeTab', 'accent', 'breadcrumb', 'title', 'subtitle'],
  },
  AddCollectionMenu: { template: '<div class="add-menu" />', props: ['typeFacets', 'accent', 'open'] },
  SearchInput: true,
  GlassTable: true,
  SectionCard: true,
  OverflowMenu: true,
  Pagination: true,
  ConfirmModal: true,
  CollectionBulkActions: true,
  Button: true,
  Icon: true,
}

async function mountPage() {
  const wrapper = mount(CollectionsIndex, {
    global: { stubs, mocks: { buildBreadcrumb: (...parts: string[]) => parts } },
  })
  await flushPromises()
  return wrapper
}

function tabLabels(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  return wrapper.findAll('.tab').map(t => t.text())
}

beforeEach(() => {
  vi.clearAllMocks()
  templates = []
  mockQuery.mockImplementation(async (doc: DocumentNode) => {
    if (operationName(doc) === 'GetCollectionFacets') return { search: { search: { facets } } }
    if (operationName(doc) === 'GetCollectionTemplateOrder') return { content: { collections: { templates: { all: templates } } } }
    return {}
  })
})

describe('Collections list', () => {
  it('lists a tab per template most-used first when no template has a saved position', async () => {
    templates = [
      { defaultAttributes: { type: 'Author' }, metadata: { name: 'Author', attributes: null } },
      { defaultAttributes: { type: 'Standard' }, metadata: { name: 'Standard', attributes: {} } },
      { defaultAttributes: { type: 'Topic' }, metadata: { name: 'Topic', attributes: null } },
    ]
    const wrapper = await mountPage()
    expect(tabLabels(wrapper)).toEqual(['All', 'Standard', 'Author', 'Topic'])
  })

  it('gives the New Collection menu the same most-used order the tabs fall back to', async () => {
    const wrapper = await mountPage()
    const menu = wrapper.findComponent('.add-menu') as VueWrapper
    expect((menu.props() as { typeFacets: Array<{ value: string }> }).typeFacets.map(f => f.value))
      .toEqual(['Standard', 'Author', 'Topic', 'Collection', 'Featured Collection'])
  })
})
