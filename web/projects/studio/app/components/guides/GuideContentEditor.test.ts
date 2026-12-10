import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, ref, shallowRef, Suspense } from 'vue'
import { getOperationAST, type DocumentNode } from 'graphql'
import * as Y from 'yjs'
import AttributesSidebar from '~/components/attributes/AttributesSidebar.vue'
import CommonSlugEditor from '~/components/common/CommonSlugEditor.vue'
import { getYDocSlugs, trackYDocChanges } from '~/utils/editor/ydoc'
import GuideContentEditor from './GuideContentEditor.vue'

vi.mock('@bosca/auth-client-browser', () => ({ useAuth: () => ({ auth: { token: 'token' } }) }))
vi.mock('~/utils/editor/attributes', () => ({ applyAttributes: vi.fn() }))
vi.mock('~/components/document/DocumentEditor.vue', () => ({
  default: defineComponent({
    inheritAttrs: false,
    props: {
      metadata: { type: Object, required: true },
      ydoc: { type: Y.Doc, required: true },
      onTitleUpdate: { type: Function, required: true },
    },
    setup(props, { expose }) {
      const title = ref(props.metadata.document.title)
      props.onTitleUpdate(title.value)
      expose({ getDocument: () => ({ title: title.value }) })
      return {
        title,
        updateTitle(event: Event) {
          title.value = (event.target as HTMLInputElement).value
          props.ydoc.getMap('testEditor').set('title', title.value)
          props.onTitleUpdate(title.value)
        },
      }
    },
    template: '<input class="document-title" :value="title" @input="updateTitle">',
  }),
}))

function newGuide() {
  return {
    __typename: 'Metadata',
    id: 'guide-1',
    version: 1,
    name: 'New Guide',
    slug: 'new-guide1795435590',
    document: { title: 'New Document' },
    guide: { type: 'LINEAR' } as { type: string } | undefined,
    workflow: { state: 'draft' },
  }
}

let persisted: ReturnType<typeof newGuide>
let ydoc: Y.Doc
let wrapper: VueWrapper
let editor: { needsSave: boolean }
const metadata = shallowRef<ReturnType<typeof newGuide>>()
const refreshMetadata = vi.fn(async () => { metadata.value = { ...persisted } })
const mutation = vi.fn<(document: DocumentNode, variables: Record<string, unknown>) => Promise<unknown>>()

vi.stubGlobal('useGraphQL', () => ({
  mutation,
  query: vi.fn(async () => ({ content: { slugAvailable: true } })),
  useAsyncQuery: () => ({ data: ref(null) }),
}))
vi.stubGlobal('useJobCancel', () => ({ requestCancel: vi.fn(), cancellingJobId: ref(null) }))
vi.stubGlobal('useUploader', () => ({}))
vi.stubGlobal('useCollaborationAndAttributes', () => ({
  ydoc: shallowRef(ydoc),
  ready: ref(true),
  attributes: new Map(),
  rawAttributes: ref({}),
  refreshState: vi.fn(),
}))

const stubs = {
  ClientOnly: { template: '<div><slot /></div>' },
  Modal: { template: '<div class="slug-modal"><slot /><slot name="footer" /></div>' },
  Button: { template: '<button><slot /></button>' },
  SlugInput: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input class="modal-slug" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)">',
  },
  AttributesSidebar,
  CommonSlugEditor,
  Badge: { template: '<span><slot /></span>' },
}

async function mountEditor() {
  await refreshMetadata()
  const Host = defineComponent({
    setup() {
      const editorRef = ref()
      return () => h(Suspense, null, {
        default: () => h(GuideContentEditor, {
          ref: (el: unknown) => {
            editorRef.value = el
            if (el) editor = el as typeof editor
          },
          metadata: metadata.value as never,
          profile: { id: 'profile-1', name: 'Alex' } as never,
          refreshMetadata,
        }),
      })
    },
  })
  wrapper = mount(Host, { global: { stubs } })
  await flushPromises()
}

async function setTitle(title: string) {
  await wrapper.get('.document-title').setValue(title)
}

function sidebarSlug() {
  return wrapper.get<HTMLInputElement>('.slug-input').element.value
}

beforeEach(() => {
  persisted = newGuide()
  ydoc = new Y.Doc()
  trackYDocChanges(ydoc)
  mutation.mockReset()
  mutation.mockImplementation(async (document, variables) => {
    if (getOperationAST(document)?.name?.value === 'SetGuideContentSlug') {
      persisted.slug = String(variables.slug)
      return { content: { metadata: { setMetadataSlug: persisted.slug } } }
    }
    return {}
  })
})

afterEach(() => {
  wrapper?.unmount()
  ydoc.destroy()
})

// Saving is covered by useAutoSlug.test.ts; these check what the editor shows
// and when it asks to be saved.
describe('Studio guide slug', () => {
  it('shows the slug generated from the title', async () => {
    await mountEditor()
    expect(sidebarSlug()).toBe('new-guide1795435590')
    expect(editor.needsSave).toBe(false)

    await setTitle('Advent Reading Plan')
    expect(sidebarSlug()).toBe('advent-reading-plan')
  })

  it('asks to be saved when an already titled guide still has its placeholder slug', async () => {
    persisted.document.title = persisted.name = 'Advent Reading Plan'
    await mountEditor()

    expect(sidebarSlug()).toBe('advent-reading-plan')
    expect(editor.needsSave).toBe(true)
  })

  it('opens the slug dialog on the generated slug', async () => {
    await mountEditor()
    await setTitle('Advent Reading Plan')
    await wrapper.get('.slug-input').trigger('click')
    expect(wrapper.get<HTMLInputElement>('.modal-slug').element.value).toBe('advent-reading-plan')
  })

  it('keeps a chosen slug when the title changes again', async () => {
    persisted.document.title = persisted.name = 'Advent Reading Plan'
    persisted.slug = 'advent-reading-plan'
    await mountEditor()

    await wrapper.get('.slug-input').trigger('click')
    await wrapper.get('.modal-slug').setValue('advent')
    const save = wrapper.get('.slug-modal').findAll('button').find(b => b.text() === 'Save')
    await save!.trigger('click')
    await flushPromises()
    expect(persisted.slug).toBe('advent')
    expect(getYDocSlugs(ydoc).get('manual-slug')).toBe('true')

    await setTitle('Christmas Reading Plan')
    expect(sidebarSlug()).toBe('advent')
  })

  it('leaves the slug of a published guide alone', async () => {
    persisted.document.title = persisted.name = 'Advent Reading Plan'
    persisted.slug = 'advent-reading-plan'
    persisted.workflow = { state: 'published' }
    await mountEditor()

    await setTitle('Christmas Reading Plan')
    expect(sidebarSlug()).toBe('advent-reading-plan')
  })

  it('leaves the slug of a guide step alone', async () => {
    persisted.guide = undefined
    persisted.name = persisted.document.title = 'New Step'
    persisted.slug = 'new-step1795435590'
    await mountEditor()

    await setTitle('Day 1')
    expect(sidebarSlug()).toBe('new-step1795435590')
  })
})
