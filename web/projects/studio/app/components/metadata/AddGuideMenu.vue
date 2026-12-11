<script setup lang="ts">
import gql from 'graphql-tag'
import type { OverflowMenuItem } from '@bosca/ui'
import { templatesInTabOrder } from '~/utils/templateOrder'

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
  query GetGuideTemplates {
    content {
      guideTemplates {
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
    }
  }
`

// addGuide is the only creation path: it builds the guide's document and
// first step from the template. Creating the metadata directly (with only
// a guide input) leaves the guide without a document, which breaks the
// intro editor's saves. setReady: true moves the new guide out of the
// pending workflow state so it lands in the editor as an editable draft.
const addGuideGql = gql`
  mutation AddGuide($templateId: UUID!, $templateVersion: Int!) {
    content {
      metadata {
        addGuide(templateId: $templateId, templateVersion: $templateVersion, setReady: true) {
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

const templates = ref<TemplateInfo[]>([])
const templatesLoading = ref(true)
const creating = ref(false)

onMounted(async () => {
  try {
    const result = await gqlQuery<{
      content: {
        guideTemplates: {
          all: Array<{
            defaultAttributes: Record<string, unknown> | null
            metadata: Omit<TemplateInfo, 'defaultAttributes'> | null
          }>
        }
      }
    }>(templatesGql)
    templates.value = result.content.guideTemplates.all
      .filter(t => t.metadata != null)
      .map(t => ({ ...t.metadata!, defaultAttributes: t.defaultAttributes }))
  } catch (e) {
    console.error('Failed to load guide templates', e)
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
    icon: 'route',
  }))
})

async function onSelect(templateId: string) {
  const template = shownTemplates.value.find(t => t.id === templateId)
  if (!template || creating.value) return
  creating.value = true
  try {
    const result = await gqlMutation<{
      content: { metadata: { addGuide: { id: string } } }
    }>(addGuideGql, {
      templateId: template.id,
      templateVersion: template.version,
    })
    const newId = result?.content?.metadata?.addGuide?.id
    if (newId) {
      await router.push(getEditorRoute(newId, 'bosca/v-guide'))
    }
  } catch (e) {
    console.error('Failed to create guide', e)
    toast.error('Failed to create guide')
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
        New Guide
      </Button>
    </template>
  </OverflowMenu>
</template>
