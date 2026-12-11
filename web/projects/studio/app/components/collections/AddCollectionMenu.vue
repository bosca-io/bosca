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
  query GetCollectionTemplates {
    content {
      collections {
        templates {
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
  }
`

// setReady: true moves the new collection out of the pending workflow state so
// it lands in the editor as an editable draft. Passing the template here lets
// the server apply its default attributes and ordering; a collection created
// without one has no fields in the editor's attributes panel until someone
// picks a template under Settings.
const createGql = gql`
  mutation CreateCollection($collection: CollectionInput!) {
    content { collection { add(collection: $collection, setReady: true) { id } } }
  }
`

interface TemplateInfo {
  id: string
  version: number
  name: string
  attributes: Record<string, unknown> | null
  defaultAttributes: Record<string, unknown> | null
}

// Offered only on an instance with no collection templates, where the menu
// would otherwise be empty. Once templates exist, collections are created from
// them: content editors do not create folders or queues.
const TYPE_ITEMS: OverflowMenuItem[] = [
  { id: 'STANDARD', label: 'Standard', icon: 'boxes' },
  { id: 'FOLDER', label: 'Folder', icon: 'folder' },
  { id: 'QUEUE', label: 'Queue', icon: 'list' },
]

// Placeholder names by type; the editor's Details panel is where naming happens.
const DEFAULT_NAMES: Record<string, string> = {
  STANDARD: 'New Collection',
  FOLDER: 'New Folder',
  QUEUE: 'New Queue',
}

const templates = ref<TemplateInfo[]>([])
const templatesLoading = ref(true)
const templatesFailed = ref(false)
const creating = ref(false)

onMounted(async () => {
  try {
    const result = await gqlQuery<{
      content: {
        collections: {
          templates: {
            all: Array<{
              defaultAttributes: Record<string, unknown> | null
              metadata: Omit<TemplateInfo, 'defaultAttributes'> | null
            }>
          }
        }
      }
    }>(templatesGql)
    templates.value = result.content.collections.templates.all
      .filter(t => t.metadata != null)
      .map(t => ({ ...t.metadata!, defaultAttributes: t.defaultAttributes }))
  } catch (e) {
    console.error('Failed to load collection templates', e)
    templatesFailed.value = true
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
  // Not the type fallback: creating without a template when templates exist
  // but could not be listed would leave the collection with no fields.
  if (templatesFailed.value) {
    return [{ id: 'failed', label: 'Could not load templates', disabled: true }]
  }
  if (templates.value.length === 0) return TYPE_ITEMS
  if (shownTemplates.value.length === 0) {
    return [{ id: 'empty', label: 'No templates available', disabled: true }]
  }
  return shownTemplates.value.map(t => ({ id: t.id, label: t.name, icon: 'boxes' }))
})

async function onSelect(id: string) {
  if (creating.value) return
  const template = shownTemplates.value.find(t => t.id === id)
  if (!template && !DEFAULT_NAMES[id]) return
  const collectionType = template ? 'STANDARD' : id
  creating.value = true
  try {
    const result = await gqlMutation<{ content: { collection: { add: { id: string } } } }>(
      createGql,
      {
        collection: {
          name: DEFAULT_NAMES[collectionType],
          collectionType,
          ...(template ? { templateMetadataId: template.id, templateMetadataVersion: template.version } : {}),
        },
      },
    )
    toast.success('Collection created')
    await router.push(`/cms/collections/${result.content.collection.add.id}`)
  } catch (e) {
    console.error('Failed to create collection', e)
    toast.error('Failed to create collection')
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
        New Collection
      </Button>
    </template>
  </OverflowMenu>
</template>
