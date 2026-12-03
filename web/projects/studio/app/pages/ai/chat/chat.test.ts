import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import Chat from './[id].vue'
import KitHarnessControls from '~/components/ai/KitHarnessControls.vue'
import KitHarnessTurn from '~/components/ai/KitHarnessTurn.vue'
import KitHarnessContext from '~/components/ai/KitHarnessContext.vue'

vi.mock('json-editor-vue', () => ({ default: { template: '<div />' } }))

describe('Kit chat page', () => {
  it('keeps progress in the composer from send through a stale ready snapshot and restore', async () => {
    const previous = { id: 'previous', sessionId: 'chat', author: 'user', created: 'earlier',
      event: { parts: [{ type: 'text', text: 'Earlier question' }] } }
    const session = { id: 'chat', title: 'Conversation', processing: false, messages: [previous],
      harnessState: { state: 'READY', cancellationRequested: false }, harnessApprovals: [] }
    const data = ref({ chatSessions: { session } })
    let finishSend: (value: unknown) => void = () => {}
    const mutation = vi.fn(() => new Promise(resolve => { finishSend = resolve }))
    vi.stubGlobal('useRoute', () => ({ params: { id: 'chat' }, query: {} }))
    vi.stubGlobal('useCurrentSubsystem', () => ({ accent: '#123' }))
    vi.stubGlobal('buildBreadcrumb', () => [])
    vi.stubGlobal('useGraphQL', () => ({ mutation,
      useAsyncQuery: () => ({ data, status: ref('success'), refresh: vi.fn() }), useSubscription: vi.fn(),
    }))
    const wrapper = mount(Chat, { global: { components: { KitHarnessControls }, stubs: {
      PageShell: { template: '<main><slot /></main>' }, PageHeader: true, Icon: true,
      Button: { template: '<button><slot /></button>' }, KitMessageContent: true,
    } } })
    const composer = wrapper.get('.chat-input-wrap')
    const footer = composer.get('.chat-input-footer')
    expect(composer.find('.harness-spinner').exists()).toBe(false)
    await composer.get('textarea').setValue('New question')
    await composer.get('.chat-send').trigger('click')
    expect(footer.get('.harness-status').text()).toBe('Kit is working…')
    expect(composer.find('.harness-spinner').exists()).toBe(true)
    const stop = footer.get('button[aria-label="Stop Kit"]')
    expect(stop.attributes('icon')).toBe('stop')
    expect(stop.text()).toBe('')
    expect(stop.element.nextElementSibling).toBe(footer.get('.chat-send').element)
    data.value.chatSessions.session = { ...session }
    finishSend({})
    await flushPromises()
    expect(composer.find('.harness-spinner').exists()).toBe(true)
    await composer.get('textarea').setValue('Another question')
    expect(footer.get('.chat-send').attributes('disabled')).toBeUndefined()
    data.value.chatSessions.session = { ...session, harnessState: { state: 'RESUMING', cancellationRequested: false } }
    await flushPromises()
    expect(composer.get('.harness-status').text()).toBe('Restoring session…')
    expect(composer.find('.harness-spinner').exists()).toBe(true)
    data.value.chatSessions.session = { ...session, messages: [...session.messages,
      { ...previous, id: 'confirmed', event: { parts: [{ type: 'text', text: 'New question' }] } },
    ] }
    await flushPromises()
    expect(composer.find('.harness-spinner').exists()).toBe(false)
    expect(composer.find('.harness-status').exists()).toBe(false)
    expect(footer.find('button[aria-label="Stop Kit"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('follows new messages only at the bottom and offers a jump while reading older messages', async () => {
    const reply = (id: string) => ({ id, sessionId: 'chat', author: 'assistant', created: id,
      event: { parts: [{ type: 'text', text: `Answer ${id}` }] } })
    const session = { id: 'chat', title: 'Conversation', processing: false, messages: [reply('1')] }
    const data = ref({ chatSessions: { session } })
    vi.stubGlobal('useRoute', () => ({ params: { id: 'chat' }, query: {} }))
    vi.stubGlobal('useCurrentSubsystem', () => ({ accent: '#123' }))
    vi.stubGlobal('buildBreadcrumb', () => [])
    vi.stubGlobal('useGraphQL', () => ({ mutation: vi.fn(),
      useAsyncQuery: () => ({ data, status: ref('success'), refresh: vi.fn() }), useSubscription: vi.fn(),
    }))
    const wrapper = mount(Chat, { global: { components: { KitHarnessControls }, stubs: {
      PageShell: { template: '<main><slot /></main>' }, PageHeader: true, Icon: true,
      Button: { template: '<button><slot /></button>' }, KitMessageContent: true,
    } } })
    const viewer = wrapper.get<HTMLElement>('.chat-messages')
    let height = 900
    let top = 600
    Object.defineProperties(viewer.element, {
      clientHeight: { value: 300 }, scrollHeight: { get: () => height },
      scrollTop: { get: () => top, set: (value: number) => { top = Math.min(value, height - 300) } },
    })
    const jump = () => wrapper.find('button[aria-label="Jump to latest messages"]')
    const publish = async (...ids: string[]) => {
      data.value.chatSessions.session = { ...session, messages: ids.map(reply) }
      await flushPromises()
    }

    height = 990
    await publish('1', '2')
    expect(top).toBe(690)
    expect(jump().exists()).toBe(false)

    viewer.element.scrollTop = 250
    await publish('1', '2')
    expect(top).toBe(250)
    expect(jump().exists()).toBe(false)

    height = 1080
    await publish('1', '2', '3')
    expect(top).toBe(250)
    expect(jump().exists()).toBe(true)
    await viewer.trigger('scroll')
    expect(jump().exists()).toBe(true)
    await jump().trigger('click')
    expect(top).toBe(780)
    expect(jump().exists()).toBe(false)

    viewer.element.scrollTop = 250
    await viewer.trigger('scroll')
    height = 1170
    await publish('1', '2', '3', '4')
    expect(jump().exists()).toBe(true)
    viewer.element.scrollTop = 870
    await viewer.trigger('scroll')
    expect(jump().exists()).toBe(false)
    height = 1260
    await publish('1', '2', '3', '4', '5')
    expect(top).toBe(960)
    wrapper.unmount()
  })

  afterEach(() => vi.useRealTimers())

  it('refreshes warm archival and recoverable cleanup without sending activity mutations', async () => {
    vi.useFakeTimers()
    const data = ref({ chatSessions: { session: { id: 'chat', title: 'Conversation', processing: false, messages: [],
      harnessState: { state: 'READY', cancellationRequested: false, failure: null as string | null }, harnessApprovals: [],
    } } })
    const mutation = vi.fn().mockResolvedValue({})
    const refresh = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('useRoute', () => ({ params: { id: 'chat' }, query: {} }))
    vi.stubGlobal('useCurrentSubsystem', () => ({ accent: '#123' }))
    vi.stubGlobal('buildBreadcrumb', () => [])
    vi.stubGlobal('useGraphQL', () => ({ mutation,
      useAsyncQuery: () => ({ data, status: ref('success'), refresh }), useSubscription: vi.fn(),
    }))
    const wrapper = mount(Chat, { global: { components: { KitHarnessControls }, mocks: { buildBreadcrumb: () => [] }, stubs: {
      PageShell: { template: '<main><slot name="header" /><slot /></main>' },
      PageHeader: { template: '<header><slot name="actions" /></header>' }, Icon: true,
      Button: { template: '<button><slot /></button>' }, KitMessageContent: true, KitAnalyticsResult: true,
      KitHarnessTurn: true, KitHarnessContent: true, KitHarnessContext: true, KitHarnessSettings: true,
      KitGraphQLResult: true, MetadataPickerModal: true, CollectionPickerModal: true, KitContextPicker: true,
    } } })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(mutation).not.toHaveBeenCalled()
    const archive = wrapper.findAll('header button').find(button => button.text() === 'Archive Session')!
    expect(archive.attributes('icon')).toBe('archive')
    expect(archive.element.previousElementSibling?.textContent).toContain('New Chat')
    await archive.trigger('click')
    await flushPromises()
    expect(refresh).toHaveBeenCalledTimes(2)
    data.value.chatSessions.session.harnessState = { state: 'STOPPING', cancellationRequested: false, failure: 'Saved harness storage is full.' }
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('storage is full')
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(3)
    data.value.chatSessions.session.harnessState = { state: 'STOPPED', cancellationRequested: false, failure: 'Saved harness cleanup failed.' }
    await flushPromises()
    await vi.advanceTimersByTimeAsync(3000)
    expect(refresh).toHaveBeenCalledTimes(4)
    data.value.chatSessions.session.harnessState.failure = null
    await flushPromises()
    await vi.advanceTimersByTimeAsync(6000)
    expect(refresh).toHaveBeenCalledTimes(4)
    expect(mutation).toHaveBeenCalledTimes(1)
    expect(mutation.mock.calls[0]![1]).toEqual({ id: 'chat' })
    wrapper.unmount()
  })

  it('merges snapshots without duplicates and sends permission and cancellation mutations', async () => {
    vi.useFakeTimers()
    const snapshot = (revision: number, text: string) => ({ id: 'turn', author: 'kit', sessionId: 'chat', created: 'now',
      event: { type: 'harness-turn', turnId: 'turn', generation: 1, epoch: 2, revision, status: 'STREAMING', text,
        tools: [{ toolCallId: 'tool', title: 'mcp.bosca.analytics_query', status: 'failed' }] },
    })
    const storedGraphQL = { data: { title: 'Stored answer', value: null }, errors: [{ message: 'A field was denied' }] }
    const legacy = { id: 'saved-graphql', author: 'kit', sessionId: 'chat', created: 'earlier',
      event: JSON.stringify({ type: 'graphql-result', dataType: '[Metadata]', sdl: 'type Metadata { title: String }', data: storedGraphQL }) }
    const session = { id: 'chat', title: 'Conversation', processing: true, messages: [snapshot(1, 'First'), legacy],
      harnessContext: { sources: [], integrations: ['bosca'], notices: [] },
      harnessState: { state: 'WAITING_FOR_APPROVAL', cancellationRequested: false },
      harnessApprovals: [{ id: 'approval', expires: 'later', request: { toolCall: { title: 'Write file' }, permissions: [{ optionId: 'deny', name: 'Deny', kind: 'reject_once' }] } }],
    }
    const data = ref({ chatSessions: { session } })
    const subscriptions: Record<string, (data: unknown) => void> = {}
    const mutation = vi.fn().mockResolvedValue({})
    const refresh = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('useRoute', () => ({ params: { id: 'chat' }, query: {} }))
    vi.stubGlobal('useCurrentSubsystem', () => ({ accent: '#123' }))
    vi.stubGlobal('buildBreadcrumb', () => [])
    vi.stubGlobal('useGraphQL', () => ({ mutation,
      useAsyncQuery: () => ({ data, status: ref('success'), refresh }),
      useSubscription: (document: { definitions: { name: { value: string } }[] }, _: unknown, callback: (data: unknown) => void) => {
        subscriptions[document.definitions[0]!.name.value] = callback
      },
    }))
    const wrapper = mount(Chat, { global: {
      components: { KitHarnessControls, KitHarnessTurn, KitHarnessContext },
      mocks: { buildBreadcrumb: () => [] },
      stubs: {
        PageShell: { template: '<main><slot name="header" /><slot /></main>' },
        PageHeader: { template: '<header><slot name="actions" /></header>' }, Icon: true,
        Modal: { emits: ['close'], template: '<section role="dialog"><button aria-label="Close chat settings" @click="$emit(\'close\')" /><slot /></section>' },
        Button: { template: '<button><slot /></button>' },
        KitMessageContent: { props: ['text'], template: '<p>{{ text }}</p>' },
        KitAnalyticsResult: true, KitHarnessContent: true,
        KitGraphQLResult: { name: 'KitGraphQLResult', props: ['data', 'dataType', 'sdl'], template: '<div class="graphql-result" />' },
        MetadataPickerModal: { emits: ['select', 'close'], template: '<button data-testid="select-source" @click="$emit(\'select\', { id: \'document\', name: \'Document\' })">Select document</button>' },
        KitContextPicker: { props: ['git'], emits: ['select', 'close'], template: '<button data-testid="select-git" @click="$emit(\'select\', { kind: \'GIT_FILE\', id: \'repository\', ref: \'main\', path: \'plan.md\' })">Select Git file</button>' },
      },
    } })
    subscriptions.AiChatHistory!({ aiChatHistory: snapshot(3, 'Newest') })
    subscriptions.AiChatHistory!({ aiChatHistory: snapshot(2, 'Delayed') })
    await flushPromises()
    expect(wrapper.findAllComponents(KitHarnessTurn)).toHaveLength(1)
    expect(wrapper.text()).toContain('Newest')
    expect(wrapper.text()).not.toContain('Delayed')
    expect(wrapper.text()).not.toContain('mcp.bosca.analytics_query')
    expect(wrapper.find('header button[aria-label="Tool activity"]').exists()).toBe(false)
    expect(wrapper.find('[role="dialog"] .chat-settings-details').exists()).toBe(false)
    await wrapper.get('.harness-approval-header button').trigger('click')
    const chatSettings = wrapper.get('header button[aria-label="Chat settings"]')
    await chatSettings.trigger('click')
    await wrapper.get('.chat-settings-details').trigger('click')
    await wrapper.get('button[aria-label="Close chat settings"]').trigger('click')
    const toolActivity = wrapper.get('header button[aria-label="Tool activity"]')
    expect(toolActivity.attributes('icon')).toBe('activity')
    expect(toolActivity.attributes('aria-pressed')).toBe('false')
    await toolActivity.trigger('click')
    expect(toolActivity.attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('mcp.bosca.analytics_query')
    await toolActivity.trigger('click')
    expect(toolActivity.attributes('aria-pressed')).toBe('false')
    expect(wrapper.text()).not.toContain('mcp.bosca.analytics_query')
    await chatSettings.trigger('click')
    await wrapper.get('.chat-settings-details').trigger('click')
    await wrapper.get('button[aria-label="Close chat settings"]').trigger('click')
    expect(wrapper.find('header button[aria-label="Tool activity"]').exists()).toBe(false)
    expect(wrapper.getComponent({ name: 'KitGraphQLResult' }).props()).toEqual({ data: storedGraphQL, dataType: '[Metadata]', sdl: 'type Metadata { title: String }' })
    subscriptions.AiChatHistory!({ aiChatHistory: legacy })
    subscriptions.AiChatHistory!({ aiChatHistory: { id: 'null-result', author: 'kit', event: { type: 'graphql-result', data: null } } })
    subscriptions.AiChatHistory!({ aiChatHistory: { id: 'false-result', author: 'kit', event: JSON.stringify({ type: 'graphql-result', data: false }) } })
    await flushPromises()
    expect(wrapper.findAllComponents({ name: 'KitGraphQLResult' }).map(component => component.props('data'))).toEqual([storedGraphQL, null, false])
    expect(mutation).not.toHaveBeenCalled()
    subscriptions.AiChatHistory!({ aiChatHistory: { id: 'legacy', author: 'kit', event: {
      type: 'assistant', parts: [{ text: 'Earlier answer' }],
    } } })
    subscriptions.AiChatHistory!({ aiChatHistory: { id: 'chart', author: 'kit', event: {
      type: 'tool-display', title: 'Earlier chart', visualizationType: 'TABLE', data: [{ count: 3 }], configuration: {},
    } } })
    await flushPromises()
    expect(wrapper.find('.chat-bubble.assistant .chat-bubble-text').text()).toBe('Earlier answer')
    expect(wrapper.get('kit-analytics-result-stub').attributes('name')).toBe('Earlier chart')
    data.value = { chatSessions: { session: { ...session, messages: [snapshot(1, 'Stale poll')] } } }
    await flushPromises()
    expect(wrapper.text()).toContain('Newest')
    await wrapper.get('.harness-actions button[aria-haspopup="dialog"]').trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Deny')!.trigger('click')
    await flushPromises()
    expect(mutation.mock.calls[0]![1]).toEqual({ id: 'chat', approvalId: 'approval', optionId: 'deny' })
    data.value.chatSessions.session.harnessApprovals = []
    data.value.chatSessions.session.harnessState.state = 'BUSY'
    await flushPromises()
    await wrapper.get('button[aria-label="Stop Kit"]').trigger('click')
    await flushPromises()
    expect(mutation.mock.calls[1]![1]).toEqual({ id: 'chat' })
    expect(refresh).toHaveBeenCalledTimes(2)
    const context = wrapper.get('.chat-input-field .chat-context-button')
    expect(context.get('button[aria-haspopup="dialog"]').attributes('icon')).toBe('plus')
    await context.get('button[aria-haspopup="dialog"]').trigger('click')
    expect(context.get('dialog').element.open).toBe(true)
    await context.findAll('dialog button').find(button => button.text() === 'Add content')!.trigger('click')
    expect(context.get('dialog').element.open).toBe(false)
    await wrapper.get('[data-testid="select-source"]').trigger('click')
    await flushPromises()
    expect(mutation.mock.calls[2]![1]).toEqual({ id: 'chat', source: 'document' })
    expect(mutation.mock.calls[2]![0].definitions[0].name.value).toBe('AddKitContextContent')
    expect(wrapper.find('[data-testid="select-source"]').exists()).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(3)
    await context.get('button[aria-haspopup="dialog"]').trigger('click')
    await context.findAll('dialog button').find(button => button.text() === 'Add Git file')!.trigger('click')
    await wrapper.get('[data-testid="select-git"]').trigger('click')
    await flushPromises()
    expect(mutation.mock.calls[3]![1]).toEqual({ id: 'chat', source: { kind: 'GIT_FILE', id: 'repository', ref: 'main', path: 'plan.md' } })
    expect(mutation.mock.calls[3]![0].definitions[0].name.value).toBe('AddKitHarnessSource')
    expect(wrapper.find('[data-testid="select-git"]').exists()).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(4)
    wrapper.unmount()
    vi.advanceTimersByTime(5000)
    expect(refresh).toHaveBeenCalledTimes(4)
  })
})
