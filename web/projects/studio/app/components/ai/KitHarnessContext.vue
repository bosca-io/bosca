<script setup lang="ts">
import type { HarnessContext } from '~/utils/kitHarness'
const props = withDefaults(defineProps<{
  context: HarnessContext
  attachments?: string[]
  collectionAttachments?: string[]
  saving?: boolean
}>(), { attachments: () => [], collectionAttachments: () => [], saving: false })
const emit = defineEmits<{
  addContent: []
  addCollection: []
  addWorkOps: []
  addGit: []
  clear: []
  remove: [kind: string, id: string, ref?: string | null, path?: string | null]
}>()
const dialog = ref<HTMLDialogElement | null>(null)
function selected(kind: string, id: string) {
  if (kind === 'COLLECTION') return props.collectionAttachments.includes(id)
  return ['METADATA', 'MEMORY'].includes(kind) && props.attachments.includes(id)
}
function remove(source: HarnessContext['sources'][number]) {
  if (source.kind === 'GIT_FILE') emit('remove', source.kind, source.id, source.ref, source.path)
  else emit('remove', source.kind, source.id)
}
function label(source: HarnessContext['sources'][number]) {
  return source.kind === 'GIT_FILE' && source.ref ? `${source.title} (${source.ref})` : source.title
}
</script>

<template>
  <div class="harness-context">
    <Button
      size="sm"
      icon="plus"
      aria-haspopup="dialog"
      :aria-label="context.sources.length ? `Add context, ${context.sources.length} attached` : 'Add context'"
      title="Add context"
      @click="dialog?.showModal()" />
    <dialog ref="dialog" class="context-dialog" aria-labelledby="kit-context-title">
      <header class="context-header">
        <h2 id="kit-context-title" tabindex="-1" autofocus>Conversation context</h2>
        <Button size="sm" @click="dialog?.close()">Close</Button>
      </header>
      <p>Choose sources for Kit to use with your next message.</p>
      <div class="context-actions">
        <Button size="sm" :disabled="saving" @click="dialog?.close(); emit('addContent')">Add content</Button>
        <Button size="sm" :disabled="saving" @click="dialog?.close(); emit('addCollection')">Add collection</Button>
        <Button size="sm" :disabled="saving" @click="dialog?.close(); emit('addWorkOps')">Add WorkOps</Button>
        <Button size="sm" :disabled="saving" @click="dialog?.close(); emit('addGit')">Add Git file</Button>
      </div>
      <ul v-if="context.sources.length" aria-label="Current context sources">
        <li v-for="source in context.sources" :key="`${source.kind}:${source.id}:${source.ref ?? ''}:${source.path ?? ''}`">
          {{ label(source) }}<span v-if="source.kind === 'COLLECTION'"> · Collection</span>
          <template v-if="source.kind === 'MEMORY'">
            <span> · Saved memory</span>
            <NuxtLink :to="`/cms/editor/${source.id}`">View or edit</NuxtLink>
          </template>
          <Button
            v-if="source.selected || selected(source.kind, source.id)"
            size="sm"
            variant="ghost"
            :disabled="saving"
            :aria-label="`Remove ${label(source)} from context`"
            @click="remove(source)">Remove</Button>
        </li>
      </ul>
      <Button
        v-if="context.selectionCount"
        size="sm"
        variant="ghost"
        :disabled="saving"
        @click="emit('clear')">Clear WorkOps and Git selections</Button>
      <p v-if="context.sources.some(source => source.kind === 'MEMORY')">Saved memories remain when a conversation is deleted. Ask to forget a memory to remove it from future context.</p>
      <p v-for="notice in context.notices" :key="notice" role="status">{{ notice }}</p>
    </dialog>
  </div>
</template>

<style scoped>
.context-dialog { position: fixed; inset: 0; box-sizing: border-box; width: min(540px, calc(100% - 32px)); max-height: calc(100dvh - 32px); margin: auto; overflow: auto; padding: 16px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--bg-1); color: var(--fg-0); font-size: 13px; }
.context-dialog::backdrop { background: rgb(0 0 0 / 35%); }
.context-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.context-header h2 { margin: 0; font-size: 15px; }
.context-dialog ul { padding-left: 20px; overflow-wrap: anywhere; }
.context-dialog p { margin: 10px 0; color: var(--fg-2); }
.context-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.context-dialog span { color: var(--fg-3); }
.context-dialog a { margin-left: 8px; }
</style>
