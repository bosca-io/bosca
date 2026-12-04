<script setup lang="ts">
import KitHarnessContent from './KitHarnessContent.vue'
import { decodeChatEvent, harnessStateLabel, safeHarnessLink } from '~/utils/kitHarness'
import type { HarnessApproval, HarnessFormAnswers, HarnessState } from '~/utils/kitHarness'
import KitHarnessForm from './KitHarnessForm.vue'
const props = defineProps<{ state?: HarnessState | null; approvals: HarnessApproval[]; processing: boolean; busy: boolean; composer?: HTMLElement | null }>()
defineEmits<{ activate: []; decide: [id: string, optionId: string, answers?: HarnessFormAnswers] }>()
defineSlots<{ default: (props: { canStop: boolean }) => unknown }>()

const approval = computed(() => props.approvals[0])
const form = computed(() => approval.value?.request.form)
const approvalActions = new Map([
  ['execute', 'run a command'],
  ['read', 'read files'],
  ['edit', 'edit files'],
  ['delete', 'delete files'],
  ['move', 'move files'],
  ['search', 'search'],
  ['fetch', 'fetch a resource'],
])
const approvalDetails = computed(() => {
  const tool = approval.value?.request.toolCall
  if (!tool) return null
  const input = decodeChatEvent(tool.rawInput)
  const title = tool.title?.trim()
  const mcp = typeof input?.server === 'string' || title?.startsWith('mcp.')
  const execution = tool.kind === 'execute' && !mcp
  const command = execution && typeof input?.command === 'string' && input.command.trim() ? input.command : null
  const directory = command && typeof input?.cwd === 'string' ? input.cwd : null
  const url = execution || tool.kind === 'fetch' ? safeHarnessLink(input?.url) : null
  const host = url && /^https?:\/\//i.test(url) ? new URL(url).host : null
  const action = host ? 'connect to a network host' : mcp ? 'use a tool'
    : approvalActions.get(tool.kind ?? '') ?? 'perform this action'
  const genericTitles = ['run command', 'run a command', 'mcp tool call approval']
  const summary = genericTitles.includes(title?.toLowerCase() ?? '') ? null : title
  const operation = mcp && typeof input?.action === 'string' ? input.action : null
  const paths = tool.locations?.map(location => location.path).filter(Boolean) ?? []
  const content = tool.content ?? []
  const missingDetails = !(summary || command || host || paths.length || content.length)
  return { action, summary, operation, mcp, command, directory, host, paths, content, missingDetails }
})
const approvalOptions = computed(() => {
  const options = approval.value?.request.permissions ?? []
  return approvalDetails.value?.missingDetails ? options.filter(option => option.kind.startsWith('reject_')) : options
})
const rememberedToolApproval = computed(() => approvalDetails.value?.mcp
  && approvalOptions.value.some(option => ['allow_session', 'allow_always'].includes(option.optionId)))
const permissionDialog = ref<HTMLDialogElement | null>(null)
const dialogPosition = ref<Record<string, string>>({})
const phase = computed(() => {
  const state = props.state?.state
  if (props.state?.cancellationRequested) return 'STOPPING'
  if (approval.value && !form.value?.asynchronous) return 'WAITING_FOR_APPROVAL'
  if (props.processing && (!state || state === 'READY' || state === 'STOPPED')) return 'BUSY'
  return state
})
const loading = computed(() => ['STARTING', 'RESUMING', 'BUSY', 'STOPPING'].includes(phase.value ?? ''))
const canStop = computed(() => Boolean(props.state?.cancellationRequested)
  || ['STARTING', 'RESUMING', 'BUSY', 'WAITING_FOR_APPROVAL'].includes(phase.value ?? ''))
const status = computed(() => phase.value && harnessStateLabel({
  state: phase.value, cancellationRequested: Boolean(props.state?.cancellationRequested),
}))

function positionPermission() {
  const bounds = props.composer?.getBoundingClientRect()
  if (!bounds?.width) return
  const viewportHeight = window.innerHeight
  const bottom = Math.max(16, Math.min(viewportHeight - bounds.top + 10, viewportHeight - 160))
  dialogPosition.value = {
    left: `${bounds.left}px`, right: 'auto', width: `${bounds.width}px`, bottom: `${bottom}px`,
    maxHeight: `${viewportHeight - bottom - 16}px`,
  }
}

function reviewPermission() {
  const dialog = permissionDialog.value
  if (!dialog || dialog.open) return
  positionPermission()
  dialog.showModal()
}

watch([permissionDialog, () => approval.value?.id], ([dialog, id]) => {
  if (id) reviewPermission()
  else dialog?.close()
}, { flush: 'post' })

watch(() => props.composer, (composer, _, onCleanup) => {
  if (!composer) return
  const reposition = () => { if (permissionDialog.value?.open) positionPermission() }
  const observer = new ResizeObserver(reposition)
  observer.observe(composer)
  window.addEventListener('resize', reposition)
  reposition()
  onCleanup(() => {
    observer.disconnect()
    window.removeEventListener('resize', reposition)
  })
}, { flush: 'post', immediate: true })
</script>

<template>
  <section class="harness-controls" aria-label="Session controls">
    <p v-if="state?.failure" class="harness-failure" role="alert">{{ state.failure }}</p>
    <div class="harness-state">
      <span v-if="status" class="harness-status" role="status">
        <span v-if="loading" class="harness-spinner" aria-hidden="true" />
        {{ status }}
      </span>
      <div class="harness-actions">
        <Button
          v-if="approval"
          size="sm"
          aria-haspopup="dialog"
          @click="reviewPermission">{{ form ? 'Review question' : 'Review permission' }}</Button>
        <Button
          v-if="!processing && (phase === 'STOPPED' || phase === 'FAILED')"
          size="sm"
          :disabled="busy"
          @click="$emit('activate')"
        >{{ phase === 'FAILED' ? 'Retry session' : 'Resume session' }}</Button>
        <slot :can-stop="canStop" />
      </div>
    </div>
    <dialog
      ref="permissionDialog"
      class="harness-approval"
      :style="dialogPosition"
      aria-labelledby="kit-permission-title">
      <template v-if="approval && form">
        <header class="harness-approval-header">
          <h2 id="kit-permission-title" tabindex="-1" autofocus>Kit needs your input</h2>
          <Button size="sm" @click="permissionDialog?.close()">Close</Button>
        </header>
        <KitHarnessForm
          :key="approval.id"
          :form="form"
          :options="approvalOptions"
          :busy="busy || Boolean(state?.cancellationRequested)"
          @decide="(option, answers) => approval && $emit('decide', approval.id, option, answers)"
        />
      </template>
      <template v-else-if="approval && approvalDetails">
        <header class="harness-approval-header">
          <h2 id="kit-permission-title" tabindex="-1" autofocus>
            {{ approvalDetails.missingDetails ? 'Kit requested permission' : 'Allow Kit to ' + approvalDetails.action + '?' }}
          </h2>
          <Button size="sm" @click="permissionDialog?.close()">Close</Button>
        </header>
        <strong v-if="approvalDetails.summary && approvalDetails.summary !== approvalDetails.command">{{ approvalDetails.summary }}</strong>
        <p v-if="approvalDetails.operation">Operation <code>{{ approvalDetails.operation }}</code></p>
        <p v-if="approvalDetails.host">Host <code>{{ approvalDetails.host }}</code></p>
        <pre v-if="approvalDetails.command" class="approval-command">{{ approvalDetails.command }}</pre>
        <p v-if="approvalDetails.directory">Working directory <code>{{ approvalDetails.directory }}</code></p>
        <p v-if="approvalDetails.paths.length">{{ approvalDetails.paths.join(', ') }}</p>
        <div v-if="approvalDetails.content.length" class="harness-approval-content">
          <KitHarnessContent v-for="(content, index) in approvalDetails.content" :key="index" :content="content" />
        </div>
        <p v-if="approvalDetails.missingDetails">
          The harness did not identify the operation.
        </p>
        <p v-if="rememberedToolApproval">Remembered approval also covers future calls to this tool with different arguments.</p>
        <div class="harness-decisions">
          <Button
            v-for="option in approvalOptions"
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
.harness-controls { display: flex; flex-direction: column; gap: 8px; padding: 8px 12px; }
.harness-state { display: flex; align-items: flex-end; gap: 8px; color: var(--fg-1); font-size: 13px; }
.harness-status, .harness-actions { display: flex; align-items: center; gap: 8px; }
.harness-status { min-width: 0; padding-block: 5px; overflow-wrap: anywhere; }
.harness-actions { min-width: 0; justify-content: flex-end; flex-wrap: wrap; margin-left: auto; }
.harness-status + .harness-actions { max-width: 68%; }
.harness-spinner { width: 14px; height: 14px; flex: 0 0 14px; box-sizing: border-box; border: 2px solid var(--line); border-top-color: currentColor; border-radius: 50%; animation: harness-spin 0.8s linear infinite; }
@keyframes harness-spin { to { transform: rotate(360deg); } }
.harness-failure { margin: 0; font-size: 13px; color: var(--fg-2); }
.harness-approval { position: fixed; inset: auto 16px 16px; box-sizing: border-box; width: min(800px, calc(100% - 32px)); max-height: calc(100dvh - 32px); margin: 0 auto; overflow: auto; border: 1px solid var(--line); background: #10131c; color: var(--fg-0); border-radius: var(--r-md); padding: 16px; font-size: 13px; }
:global([data-theme="light"]) .harness-approval { background: #fff; }
.harness-approval[open] { animation: harness-approval-rise 180ms ease-out; }
@keyframes harness-approval-rise { from { transform: translateY(20px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .harness-spinner, .harness-approval[open] { animation: none; } }
.harness-approval::backdrop { background: rgb(0 0 0 / 35%); }
.harness-approval-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.harness-approval-header h2 { margin: 0; font-size: 15px; }
.harness-approval p { overflow-wrap: anywhere; }
.approval-command {
  background: var(--bg-2);
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  margin: 8px 0;
  padding: 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.harness-approval-content { display: grid; gap: 8px; margin-top: 10px; }
.harness-decisions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
</style>
