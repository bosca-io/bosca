import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { print } from 'graphql'
import AttributesFile from './AttributesFile.vue'
import type { AttributeState } from '~/utils/editor/attribute'
import type { Uploader } from '~/utils/editor/uploader'

const mockGqlQuery = vi.fn().mockResolvedValue({ content: { metadata: null } })
vi.stubGlobal('useGraphQL', () => ({ query: mockGqlQuery, useSubscription: vi.fn() }))

const mockUploader = {
  upload: vi.fn().mockResolvedValue('uploaded-id'),
}

function makeAttribute(overrides: Record<string, unknown> = {}) {
  return {
    key: 'video.featured',
    metadata: null,
    configuration: {},
    changeRef: { value: '0' },
    addListener: vi.fn(),
    removeListener: vi.fn(),
    ...overrides,
  } as unknown as AttributeState
}

const stubs = {
  ClientOnly: { template: '<slot />' },
  Icon: { template: '<span class="icon" />', props: ['name', 'size', 'color'] },
  Badge: { template: '<span class="badge"><slot /></span>' },
  AttributesTitlebar: { template: '<div class="titlebar" />' },
  SMediaPlayer: { template: '<div class="mock-player" />', props: ['item'] },
  LazyTimeEventsEditor: { template: '<div class="mock-timeline-editor" />' },
  AttributesFileSelectorModal: {
    template: '<div class="mock-selector" />',
    props: ['onSelected', 'searchFilter', 'allowYouTube'],
    emits: ['close'],
  },
}

function mountFile(attribute = makeAttribute(), editable = true) {
  return mount(AttributesFile, {
    props: {
      item: null,
      attribute,
      uploader: mockUploader as unknown as Uploader,
      editable,
      toolsEnabled: false,
      onRunTool: vi.fn(),
    },
    global: { stubs },
  })
}

describe('AttributesFile', () => {
  beforeEach(() => vi.clearAllMocks())

  it('opens the asset selector on dropzone click instead of a file dialog', async () => {
    const wrapper = mountFile()
    expect(wrapper.find('.mock-selector').exists()).toBe(false)
    await wrapper.find('.file-dropzone').trigger('click')
    expect(wrapper.find('.mock-selector').exists()).toBe(true)
  })

  it('does not render a native file input', () => {
    const wrapper = mountFile()
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
  })

  it('passes the attribute searchFilter to the selector', async () => {
    const attribute = makeAttribute({ configuration: { searchFilter: 'contentType STARTS WITH "video/"' } })
    const wrapper = mountFile(attribute)
    await wrapper.find('.file-dropzone').trigger('click')
    const selector = wrapper.findComponent('.mock-selector') as VueWrapper
    expect((selector.props() as Record<string, unknown>).searchFilter).toBe('contentType STARTS WITH "video/"')
  })

  it.each([true, false, undefined])('passes allowYouTube configuration (%s) to the selector', async (allowYouTube) => {
    const wrapper = mountFile(makeAttribute({ configuration: { allowYouTube } }))
    await wrapper.find('.file-dropzone').trigger('click')
    const selector = wrapper.findComponent('.mock-selector') as VueWrapper
    expect((selector.props() as Record<string, unknown>).allowYouTube).toBe(allowYouTube === true)
  })

  it('sets the attribute metadata when an asset is selected', async () => {
    const attribute = makeAttribute({ configuration: { relationship: 'video.featured' } })
    const wrapper = mountFile(attribute)
    await wrapper.find('.file-dropzone').trigger('click')
    const selector = wrapper.findComponent('.mock-selector') as VueWrapper
    const onSelected = (selector.props() as Record<string, unknown>).onSelected as (
      _item: { id: string; name: string; contentType: string },
    ) => void
    onSelected({ id: 'asset-1', name: 'Intro Video', contentType: 'video/mp4' })
    expect((attribute as unknown as { metadata: unknown }).metadata).toEqual({
      id: 'asset-1',
      relationship: 'video.featured',
      contentType: 'video/mp4',
      attributes: { sort: 0 },
      name: 'Intro Video',
    })
  })

  it('still uploads files dropped onto the dropzone', async () => {
    const attribute = makeAttribute()
    const wrapper = mountFile(attribute)
    const file = new File(['x'], 'clip.mp4', { type: 'video/mp4' })
    await wrapper.find('.file-dropzone').trigger('drop', { dataTransfer: { files: [file] } })
    await flushPromises()
    expect(mockUploader.upload).toHaveBeenCalledWith(file, 'en-US')
    expect((attribute as unknown as { metadata: { id: string } }).metadata.id).toBe('uploaded-id')
  })

  it('does not render the dropzone when a file is already set', () => {
    const attribute = makeAttribute({
      metadata: { id: 'meta-1', name: 'clip.mp4', contentType: 'application/pdf', attributes: {} },
    })
    const wrapper = mountFile(attribute)
    expect(wrapper.find('.file-dropzone').exists()).toBe(false)
    expect(wrapper.find('.file-name').text()).toBe('clip.mp4')
  })

  describe('YouTube videos', () => {
    function youtubeVideo(id: string, attributes: Record<string, unknown> = {}) {
      return { id, name: 'New Metadata', relationship: 'video.featured', contentType: 'bosca/x-youtube-video', attributes }
    }

    function playerYouTubeId(wrapper: VueWrapper) {
      const player = wrapper.findComponent('.mock-player') as VueWrapper
      return (player.props() as { item: { attributes: Record<string, unknown> } }).item.attributes['youtube.id']
    }

    function youtubeIdQueries() {
      return mockGqlQuery.mock.calls.filter(([document]) => print(document).includes('GetFileAttrYouTubeId'))
    }

    afterEach(() => {
      mockGqlQuery.mockReset().mockResolvedValue({ content: { metadata: null } })
    })

    it('plays a video whose link has no YouTube ID, without changing the link', async () => {
      mockGqlQuery.mockResolvedValue({ content: { metadata: { id: 'video-1', attributes: { 'youtube.id': 'F3FfiEMfmiI' } } } })
      const attribute = makeAttribute({ metadata: youtubeVideo('video-1') })
      const wrapper = mountFile(attribute)
      const before = wrapper.find('.mock-player').element
      await flushPromises()

      expect(youtubeIdQueries().map(([, variables]) => variables)).toEqual([{ id: 'video-1' }])
      expect(playerYouTubeId(wrapper)).toBe('F3FfiEMfmiI')
      // SMediaPlayer can't start on an ID that arrives after it mounts, so it has to be a new one.
      expect(wrapper.find('.mock-player').element).not.toBe(before)
      expect(attribute.metadata).toEqual(youtubeVideo('video-1'))
    })

    it('uses the YouTube ID on the link without looking up the video', async () => {
      const wrapper = mountFile(makeAttribute({ metadata: youtubeVideo('video-1', { 'youtube.id': 'dQw4w9WgXcQ' }) }))
      await flushPromises()
      expect(playerYouTubeId(wrapper)).toBe('dQw4w9WgXcQ')
      expect(youtubeIdQueries()).toHaveLength(0)
    })

    it('does not look up a YouTube ID for other files', async () => {
      mountFile(makeAttribute({ metadata: { id: 'clip-1', name: 'clip.mp4', contentType: 'video/mp4', attributes: {} } }))
      await flushPromises()
      expect(youtubeIdQueries()).toHaveLength(0)
    })

    it('ignores a lookup that finishes after the video was replaced', async () => {
      const lookups: Record<string, (_result: unknown) => void> = {}
      mockGqlQuery.mockImplementation((document, { id }) => print(document).includes('GetFileAttrYouTubeId')
        ? new Promise((resolve) => { lookups[id] = resolve })
        : Promise.resolve({ content: { metadata: null } }))
      const result = (youtubeId: string) => ({ content: { metadata: { attributes: { 'youtube.id': youtubeId } } } })
      const wrapper = mountFile(makeAttribute({ metadata: youtubeVideo('old') }))
      await wrapper.setProps({ attribute: makeAttribute({ metadata: youtubeVideo('new') }) })
      lookups.new!(result('newVideoId1'))
      lookups.old!(result('oldVideoId1'))
      await flushPromises()
      expect(playerYouTubeId(wrapper)).toBe('newVideoId1')
    })

    it('still shows the video name and actions when the lookup fails', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      mockGqlQuery.mockRejectedValue(new Error('offline'))
      const wrapper = mountFile(makeAttribute({ metadata: youtubeVideo('video-1') }))
      await flushPromises()
      expect(wrapper.find('.file-name').text()).toBe('New Metadata')
      expect(wrapper.text()).toContain('Clear')
      expect(error).toHaveBeenCalled()
      error.mockRestore()
    })
  })
})
