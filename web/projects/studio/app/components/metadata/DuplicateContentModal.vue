<script setup lang="ts">
import gql from 'graphql-tag'
import type { Metadata, MetadataMutation_DuplicateArgs } from '~/types/graphql'
import { generateSlug } from '~/utils/slug'

const props = defineProps<{
  source: Pick<Metadata, 'id' | 'version' | 'name'>
  kind: 'Document' | 'Guide'
  accent?: string
  hasUnsavedChanges: boolean
  save: () => Promise<boolean>
}>()

const emit = defineEmits<{
  close: []
  created: [id: string]
}>()

const { mutation } = useGraphQL()
const toast = useToast()
const name = ref(`Copy of ${props.source.name}`)
const slug = ref(generateSlug(name.value))
const duplicating = ref(false)

const duplicateGql = gql`
  mutation DuplicateContent($id: UUID!, $version: Int!, $name: String!, $slug: String!) {
    content { metadata { duplicate(id: $id, version: $version, name: $name, slug: $slug) { id } } }
  }
`

function close() {
  if (!duplicating.value) emit('close')
}

async function duplicate() {
  const variables: MetadataMutation_DuplicateArgs = {
    id: props.source.id,
    version: props.source.version,
    name: name.value.trim(),
    slug: slug.value,
  }
  if (!variables.name || !variables.slug || duplicating.value) return
  duplicating.value = true
  try {
    if (props.hasUnsavedChanges && !await props.save()) return
    const result = await mutation<{ content: { metadata: { duplicate: Pick<Metadata, 'id'> } } }>(duplicateGql, variables)
    const id = result?.content?.metadata?.duplicate?.id
    if (!id) throw new Error(`Failed to duplicate ${props.kind.toLowerCase()}`)
    toast.success(`${props.kind} duplicated`)
    emit('created', id)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : `Failed to duplicate ${props.kind.toLowerCase()}`)
  } finally {
    duplicating.value = false
  }
}
</script>

<template>
  <Modal
    :title="`Duplicate ${kind}`"
    :subtitle="hasUnsavedChanges ? 'Your changes will be saved before creating the copy.' : undefined"
    icon="copy"
    :accent="accent"
    width="420px"
    @close="close"
  >
    <div class="duplicate-fields">
      <TextInput v-model="name" label="Name" :disabled="duplicating" @keydown.enter.prevent="duplicate" />
      <SlugInput v-model="slug" :source="name" label="Slug" :disabled="duplicating" @keydown.enter.prevent="duplicate" />
    </div>
    <template #footer>
      <Button size="sm" :disabled="duplicating" @click="close">Cancel</Button>
      <Button size="sm" primary :accent="accent" :disabled="!name.trim() || !slug || duplicating" @click="duplicate">
        {{ duplicating ? 'Duplicating…' : hasUnsavedChanges ? 'Save and Duplicate' : 'Duplicate' }}
      </Button>
    </template>
  </Modal>
</template>

<style scoped>
.duplicate-fields {
  display: grid;
  gap: 12px;
}
</style>
