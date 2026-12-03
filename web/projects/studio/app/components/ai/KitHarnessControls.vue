<script setup lang="ts">
import KitHarnessContent from './KitHarnessContent.vue'
import { harnessStateLabel } from '~/utils/kitHarness'
import type { HarnessApproval, HarnessState } from '~/utils/kitHarness'
const props = defineProps<{ state?: HarnessState | null; approvals: HarnessApproval[]; processing: boolean; busy: boolean }>()
defineEmits<{ cancel: []; activate: []; archive: []; decide: [id: string, optionId: string] }>()

const approval = computed(() => props.approvals[0])
const permissionDialog = ref<HTMLDialogElement | null>(null)
const phase = computed(() => {
  const state = props.state?.state
  if (props.state?.cancellationRequested) return 'STOPPING'
  if (approval.value) return 'WAITING_FOR_APPROVAL'
  if (props.processing && (!state || state === 'READY' || state === 'STOPPED')) return 'BUSY'
  return state
})
const loading = computed(() => ['STARTING', 'RESUMING', 'BUSY', 'STOPPING'].includes(phase.value ?? ''))
const status = computed(() => phase.value && harnessStateLabel({
  state: phase.value, cancellationRequested: Boolean(props.state?.cancellationRequested),
}))

function reviewPermission() {
  const dialog = permissionDialog.value
  if (dialog && !dialog.open) dialog.showModal()
}

watch([permissionDialog, () => approval.value?.id], ([dialog, id]) => {
  if (id) reviewPermission()
  else dialog?.close()
}, { flush: 'post' })
</script>

<template>
  <section v-if="phase" class="harness-controls" aria-label="Session controls">
    <div class="harness-state">
      <span class="harness-status" role="status">
        <span v-if="loading" class="harness-spinner" aria-hidden="true" />
        {{ status }}
      </span>
      <div class="harness-actions">
        <Button v-if="approval" size="sm" aria-haspopup="dialog" @click="reviewPermission">Review permission</Button>
        <Button
          v-if="!processing && ['STOPPED', 'FAILED'].includes(phase)"
          size="sm"
          :disabled="busy"
          @click="$emit('activate')"
        >{{ phase === 'FAILED' ? 'Retry session' : 'Resume session' }}</Button>
        <Button
          v-if="phase === 'READY'"
          size="sm"
          :disabled="busy"
          @click="$emit('archive')"
        >Archive session</Button>
        <Button
          v-if="state && (processing || ['STARTING', 'RESUMING', 'BUSY', 'WAITING_FOR_APPROVAL'].includes(phase))"
          size="sm"
          :disabled="busy || state.cancellationRequested"
          @click="$emit('cancel')"
        >{{ state.cancellationRequested ? 'Stopping…' : 'Stop' }}</Button>
      </div>
    </div>
    <p v-if="state?.failure" class="harness-failure" role="alert">{{ state.failure }}</p>
    <dialog ref="permissionDialog" class="harness-approval" aria-labelledby="kit-permission-title">
      <template v-if="approval">
        <header class="harness-approval-header">
          <h2 id="kit-permission-title" tabindex="-1" autofocus>Kit needs your permission</h2>
          <Button size="sm" @click="permissionDialog?.close()">Close</Button>
        </header>
        <strong v-if="approval.request.toolCall.title">{{ approval.request.toolCall.title }}</strong>
        <p v-if="approval.request.toolCall.locations?.length">{{ approval.request.toolCall.locations.map(location => location.path).join(', ') }}</p>
        <div v-if="approval.request.toolCall.content?.length" class="harness-approval-content">
          <KitHarnessContent v-for="(content, index) in approval.request.toolCall.content" :key="index" :content="content" />
        </div>
        <div class="harness-decisions">
          <Button
            v-for="option in approval.request.permissions"
            :key="option.optionId"
            size="sm"
            :disabled="busy || state?.cancellationRequested"
            @click="$emit('decide', approval.id, option.optionId)"
          >{{ option.name }}</Button>
        </div>
      </template>
    </dialog>
  </section>
</template>

<style scoped>
.harness-controls { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--line); }
.harness-state { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; color: var(--fg-1); font-size: 13px; }
.harness-status, .harness-actions { display: flex; align-items: center; gap: 8px; }
.harness-actions { flex-wrap: wrap; margin-left: auto; }
.harness-spinner { width: 14px; height: 14px; flex: 0 0 14px; box-sizing: border-box; border: 2px solid var(--line); border-top-color: currentColor; border-radius: 50%; animation: harness-spin 0.8s linear infinite; }
@keyframes harness-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .harness-spinner { animation: none; } }
.harness-failure { margin: 0; font-size: 13px; color: var(--fg-2); }
.harness-approval { position: fixed; inset: auto 16px 16px; box-sizing: border-box; width: min(800px, calc(100% - 32px)); max-height: calc(100dvh - 32px); margin: 0 auto; overflow: auto; border: 1px solid var(--line); background: var(--bg-1); color: var(--fg-0); border-radius: var(--r-md); padding: 16px; font-size: 13px; }
.harness-approval::backdrop { background: rgb(0 0 0 / 35%); }
.harness-approval-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.harness-approval-header h2 { margin: 0; font-size: 15px; }
.harness-approval p { overflow-wrap: anywhere; }
.harness-approval-content { display: grid; gap: 8px; margin-top: 10px; }
.harness-decisions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
</style>
