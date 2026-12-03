import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, shallowRef, Suspense, watch } from 'vue'
import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import MDCRenderer from '@nuxtjs/mdc/runtime/components/MDCRenderer.vue'
import KitMessageContent from './KitMessageContent.vue'

vi.mock('~/components/document/MermaidDiagram.vue', () => ({
  default: { props: ['content'], template: '<div data-testid="mermaid-diagram">{{ content }}</div>' },
}))

const imageUrl = '/api/v1/content/metadata/download?id=8055a7a3-36de-49ca-bc2d-bf7ed34f1092'
const imageId = '8055a7a3-36de-49ca-bc2d-bf7ed34f1092'
const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}
const IconStub = { template: '<span />' }

// Nuxt supplies MDC's async-data lifecycle; exercise the installed parser and
// renderer here with the same source and options passed by CommonMarkdown.
const Mdc = defineComponent({
  inheritAttrs: false,
  props: { value: { type: String, required: true }, parserOptions: Object },
  async setup(props, { slots }) {
    const parsed = shallowRef(await parseMarkdown(props.value, props.parserOptions))
    watch(() => props.value, async value => { parsed.value = await parseMarkdown(value, props.parserOptions) })
    return () => slots.default?.(parsed.value)
  },
})

async function mountContent(text: string) {
  const wrapper = mount(defineComponent({
    props: { text: { type: String, required: true } },
    setup: props => () => h(Suspense, {}, { default: () => h(KitMessageContent, { text: props.text }) }),
  }), {
    props: { text },
    global: {
      components: { MDCRenderer },
      stubs: {
        MDC: Mdc,
        NuxtLink: NuxtLinkStub,
        Icon: IconStub,
      },
    },
  })
  await flushPromises()
  await vi.waitFor(() => expect(wrapper.find('.kit-message-fallback, .markdown-fallback').exists()).toBe(false))
  return wrapper
}

describe('KitMessageContent', () => {
  it('hands a fenced Mermaid chart to the diagram renderer and keeps other code blocks', async () => {
    const chart = 'xychart-beta\n    title "Daily activity"\n    x-axis ["Nov 30", "Dec 1"]\n    line [12, 28]'
    const wrapper = await mountContent(`**Daily activity**\n\n\`\`\`mermaid\n${chart}\n\`\`\`\n\n\`\`\`text\nSample code\n\`\`\``)
    await vi.waitFor(() => expect(wrapper.get('[data-testid="mermaid-diagram"]').text()).toBe(chart))
    expect(wrapper.get('strong').text()).toBe('Daily activity')
    expect(wrapper.get('pre').text()).toBe('Sample code')
  })

  it('keeps the reply visible without requiring a Suspense boundary from its parent', async () => {
    const wrapper = mount(KitMessageContent, {
      props: { text: 'You have **1 document** accessible in Bosca.' },
      global: { components: { MDCRenderer }, stubs: { MDC: Mdc, NuxtLink: NuxtLinkStub, Icon: IconStub } },
    })
    expect(wrapper.text()).toContain('You have')
    await vi.waitFor(() => expect(wrapper.get('strong').text()).toBe('1 document'))
    expect(wrapper.text()).not.toContain('**')
    wrapper.unmount()
  })
  it('renders a generated Bosca image while preserving the surrounding response', async () => {
    const wrapper = await mountContent(
      `Done — I generated a realistic sunset landscape.\n\n![Generated Image](${imageUrl})`,
    )

    expect(wrapper.text()).toContain('Done — I generated a realistic sunset landscape.')
    expect(wrapper.get('img').attributes()).toMatchObject({
      src: imageUrl,
      alt: 'Generated Image',
      loading: 'lazy',
    })
    expect(wrapper.get('.kit-message-image-link').attributes()).toMatchObject({
      href: imageUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
    })
    expect(wrapper.get('.kit-message-image-metadata-link').attributes()).toMatchObject({
      href: `/cms/metadata/${imageId}`,
      'aria-label': 'View metadata for Generated Image',
    })
    expect(wrapper.get('.kit-message-image-metadata-link').text()).toBe('View metadata')
  })

  it('renders multiple known Bosca image URL forms and supplies fallback alt text', async () => {
    const secondId = 'f1f53f71-76bf-49cb-8100-17f514572ac0'
    const wrapper = await mountContent([
      `![](${imageUrl})`,
      `![Edited image](/content/image/${secondId}.png)`,
    ].join('\n'))

    expect(wrapper.findAll('img').map(image => ({
      alt: image.attributes('alt'),
      src: image.attributes('src'),
    }))).toEqual([
      { alt: 'Generated image', src: imageUrl },
      { alt: 'Edited image', src: `/content/image/${secondId}.png` },
    ])
    expect(wrapper.findAll('.kit-message-image-metadata-link').map(link => link.attributes('href'))).toEqual([
      `/cms/metadata/${imageId}`,
      `/cms/metadata/${secondId}`,
    ])
  })

  it.each([
    '![Remote image](https://example.com/tracker.png)',
    '![Protocol-relative image](//example.com/tracker.png)',
    '![Inline payload](data:image/svg+xml,<svg></svg>)',
    '![Wrong endpoint](/api/v1/content/metadata/download?id=not-a-uuid)',
  ])('keeps an untrusted image reference escaped as text: %s', async (text) => {
    const wrapper = await mountContent(text)

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.kit-message-image-metadata-link').exists()).toBe(false)
    expect(decodeURI(wrapper.text())).toBe(text)
  })

  it('shows an explicit fallback when a Bosca image cannot load', async () => {
    const wrapper = await mountContent(`![Generated Image](${imageUrl})`)

    await wrapper.get('img').trigger('error')

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.get('.kit-message-image-error').text()).toContain('Couldn’t load Generated Image.')
    expect(wrapper.get('.kit-message-image-error a').attributes('href')).toBe(imageUrl)
    expect(wrapper.get('.kit-message-image-metadata-link').attributes('href')).toBe(`/cms/metadata/${imageId}`)
  })

  it('formats the response and maps a Bosca document link to Studio', async () => {
    const id = 'cdd690fc-8e8c-4a35-9005-f8cfcc20a2a9'
    const wrapper = await mountContent(`I’ll create a Bosca document.\n\nCreated [Flying Squirrels](bosca://content/metadata/${id}).\n\n**Topics**\n\n- Gliding\n- Habitat\n\n\`bosca://content/metadata/${id}\``)
    expect(wrapper.get('a').text()).toBe('Flying Squirrels')
    expect(wrapper.get('a').attributes('href')).toBe(`/cms/editor/${id}`)
    expect(wrapper.get('strong').text()).toBe('Topics')
    expect(wrapper.findAll('li').map(item => item.text())).toEqual(['Gliding', 'Habitat'])
    expect(wrapper.get('code').text()).toBe(`bosca://content/metadata/${id}`)
    expect(wrapper.findAll('p')[0]!.text()).toBe('I’ll create a Bosca document.')
    expect(wrapper.findAll('p')[1]!.text()).toBe('Created Flying Squirrels.')
  })

  it('renders the document link in the saved flying-squirrels reply', async () => {
    const wrapper = await mountContent('I’ll create a Bosca document with an overview of flying squirrels.Created [Flying Squirrels](bosca://content/metadata/cdd690fc-8e8c-4a35-9005-f8fccc20a2a9), covering gliding, habitat, diet, nighttime behavior, and their role in forests.')
    expect(wrapper.get('a').text()).toBe('Flying Squirrels')
    expect(wrapper.get('a').attributes('href')).toBe('/cms/editor/cdd690fc-8e8c-4a35-9005-f8fccc20a2a9')
    expect(wrapper.text()).not.toContain('bosca://')
    expect(wrapper.text()).not.toContain('[Flying Squirrels]')
    expect(wrapper.text()).toContain('covering gliding, habitat, diet, nighttime behavior, and their role in forests.')
  })

  it.each(['javascript:alert%281%29', 'data:text/html,unsafe', '//remote.test', 'bosca://unknown/path'])('keeps an unsafe or unknown link as plain text: %s', async href => {
    const wrapper = await mountContent(`[Source](${href})`)
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.text()).toBe('Source')
  })

  it('renders ordinary links while keeping raw HTML and component instructions inert', async () => {
    const wrapper = await mountContent('---\nmdc:\n  components:\n    p: KitMessageImage\n---\n[Source](https://example.com/read)\n\n<script>alert(1)</script>\n\n::KitMessageImage{src="https://example.com/tracker.png"}')
    expect(wrapper.get('a').attributes()).toMatchObject({ href: 'https://example.com/read', target: '_blank', rel: 'noopener noreferrer' })
    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('::KitMessageImage')
  })

  it('updates formatted links when streamed text completes', async () => {
    const wrapper = await mountContent('Created [Flying')
    await wrapper.setProps({ text: `Created [Flying Squirrels](bosca://content/metadata/${imageId}).` })
    await flushPromises()
    expect(wrapper.get('a').text()).toBe('Flying Squirrels')
    expect(wrapper.get('a').attributes('href')).toBe(`/cms/editor/${imageId}`)
  })
})
