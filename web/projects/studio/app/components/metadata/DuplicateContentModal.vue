<script setup lang="ts">
import gql from 'graphql-tag'
import type { Metadata, MetadataMutation_DuplicateArgs } from '~/types/graphql'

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
const duplicating = ref(false)

const duplicateGql = gql`
  mutation DuplicateContent($id: UUID!, $version: Int!, $name: String!) {
    content { metadata { duplicate(id: $id, version: $version, name: $name) { id } } }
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
  }
  if (!variables.name || duplicating.value) return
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
    <TextInput v-model="name" label="Name" :disabled="duplicating" @keydown.enter.prevent="duplicate" />
    <template #footer>
      <Button size="sm" :disabled="duplicating" @click="close">Cancel</Button>
      <Button size="sm" primary :accent="accent" :disabled="!name.trim() || duplicating" @click="duplicate">
        {{ duplicating ? 'Duplicating…' : hasUnsavedChanges ? 'Save and Duplicate' : 'Duplicate' }}
      </Button>
    </template>
  </Modal>
</template>
