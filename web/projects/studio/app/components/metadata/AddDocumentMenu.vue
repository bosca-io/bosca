<script setup lang="ts">
import gql from 'graphql-tag'
import type { OverflowMenuItem } from '@bosca/ui'
import { templatesInTabOrder } from '~/utils/templateOrder'
import { isSystemDocumentType } from '~/utils/systemDocumentTypes'

const props = withDefaults(defineProps<{
  accent?: string
  /**
   * The list's type facets, most-used first: the order the filter tabs fall
   * back to for templates with no saved position. The menu follows it too, so
   * it lists templates in the same order as the tabs beside it.
   */
  typeFacets?: Array<{ value: string }>
}>(), {
  accent: '#5ec5ff',
  typeFacets: () => [],
})

/** Lets pages open the menu programmatically (e.g. the command palette's ?new=1 trigger). */
const open = defineModel<boolean>('open', { default: false })

const { query: gqlQuery, mutation: gqlMutation } = useGraphQL()
const router = useRouter()
const toast = useToast()

const templatesGql = gql`
  query GetDocumentTemplates {
    content {
      collections {
        root {
          id
        }
      }
      documentTemplates {
        all {
          defaultAttributes
          metadata {
            id
            version
            name
            attributes
          }
        }
      }
      guideTemplates {
        all {
          steps {
            metadata { id }
            modules { metadata { id } }
          }
        }
      }
    }
  }
`

// setReady: true moves the new document out of the pending workflow state so
// it lands in the editor as an editable draft.
const addDocumentGql = gql`
  mutation AddDocument($parentCollectionId: UUID!, $templateId: UUID!, $templateVersion: Int!) {
    content {
      metadata {
        addDocument(parentCollectionId: $parentCollectionId, templateId: $templateId, templateVersion: $templateVersion, setReady: true) {
          id
        }
      }
    }
  }
`

interface TemplateInfo {
  id: string
  version: number
  name: string
  attributes: Record<string, unknown> | null
  defaultAttributes: Record<string, unknown> | null
}

interface DocumentTemplateEntry {
  defaultAttributes: Record<string, unknown> | null
  metadata: Omit<TemplateInfo, 'defaultAttributes'> | null
}

interface GuideTemplateEntry {
  steps: Array<{
    metadata: { id: string } | null
    modules: Array<{ metadata: { id: string } | null }>
  }>
}

// WorkOps and Feeds templates: their documents are created by those modules.
function isSystemTemplate(entry: DocumentTemplateEntry): boolean {
  return isSystemDocumentType(entry.defaultAttributes?.type)
}

// Templates a guide uses for its steps or modules. Step documents are created
// inside their guide, so they don't belong in the top-level New Document menu.
function guideStepTemplateIds(guides: GuideTemplateEntry[]): Set<string> {
  const ids = new Set<string>()
  for (const guide of guides) {
    for (const step of guide.steps) {
      if (step.metadata) ids.add(step.metadata.id)
      for (const mod of step.modules) {
        if (mod.metadata) ids.add(mod.metadata.id)
      }
    }
  }
  return ids
}

const templates = ref<TemplateInfo[]>([])
const rootCollectionId = ref<string>('')
const templatesLoading = ref(true)
const creating = ref(false)

onMounted(async () => {
  try {
    const result = await gqlQuery<{
      content: {
        collections: { root: { id: string } }
        documentTemplates: { all: DocumentTemplateEntry[] }
        guideTemplates: { all: GuideTemplateEntry[] }
      }
    }>(templatesGql)
    rootCollectionId.value = result.content.collections.root.id
    const stepIds = guideStepTemplateIds(result.content.guideTemplates.all)
    templates.value = result.content.documentTemplates.all
      .filter(t => !isSystemTemplate(t) && t.metadata != null)
      .map(t => ({ ...t.metadata!, defaultAttributes: t.defaultAttributes }))
      .filter(m => m.attributes?.['template.type.sub'] === undefined)
      .filter(m => !stepIds.has(m.id))
  } catch (e) {
    console.error('Failed to load document templates', e)
  } finally {
    templatesLoading.value = false
  }
})

// The same templates, in the same order, as the list's filter tabs: a template
// switched off on Settings → Templates is not offered here either.
const shownTemplates = computed(() => templatesInTabOrder(templates.value, props.typeFacets))

const menuItems = computed<OverflowMenuItem[]>(() => {
  if (templatesLoading.value) {
    return [{ id: 'loading', label: 'Loading templates…', disabled: true }]
  }
  if (shownTemplates.value.length === 0) {
    return [{ id: 'empty', label: 'No templates available', disabled: true }]
  }
  return shownTemplates.value.map(t => ({
    id: t.id,
    label: t.name,
    icon: 'file',
  }))
})

async function onSelect(templateId: string) {
  const template = shownTemplates.value.find(t => t.id === templateId)
  if (!template || !rootCollectionId.value || creating.value) return
  creating.value = true
  try {
    const result = await gqlMutation<{
      content: { metadata: { addDocument: { id: string } } }
    }>(addDocumentGql, {
      parentCollectionId: rootCollectionId.value,
      templateId: template.id,
      templateVersion: template.version,
    })
    const newId = result?.content?.metadata?.addDocument?.id
    if (newId) {
      await router.push(getEditorRoute(newId, 'bosca/v-document'))
    }
  } catch (e) {
    console.error('Failed to create document', e)
    toast.error('Failed to create document')
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <OverflowMenu
    v-model:open="open"
    :items="menuItems"
    @select="onSelect"
  >
    <template #default="{ toggle }">
      <Button
        primary
        icon="plus"
        size="sm"
        :accent="accent"
        :disabled="creating"
        @click="toggle">
        New Document
      </Button>
    </template>
  </OverflowMenu>
</template>
