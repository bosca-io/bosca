import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SlugInput from '../../../../../packages/ui/src/components/SlugInput.vue'
import DuplicateContentModal from './DuplicateContentModal.vue'

const mutation = vi.fn()
const save = vi.fn()
const toastError = vi.fn()

vi.stubGlobal('useGraphQL', () => ({ mutation }))
vi.stubGlobal('useToast', () => ({ error: toastError, success: vi.fn() }))

function mountModal(kind: 'Guide' | 'Document', hasUnsavedChanges = false) {
  return mount(DuplicateContentModal, {
    props: {
      source: { id: 'original', version: 3, name: 'Original' },
      kind,
      hasUnsavedChanges,
      save,
    },
    global: {
      components: { SlugInput },
      stubs: {
        Icon: true,
        Modal: { template: '<div><slot /><slot name="footer" /></div>' },
        Button: { template: '<button><slot /></button>' },
        TextInput: {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
      },
    },
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  mutation.mockResolvedValue({ content: { metadata: { duplicate: { id: 'copy' } } } })
})

describe('DuplicateContentModal', () => {
  it('previews a slug from the name and submits it with the selected guide version', async () => {
    const modal = mountModal('Guide')
    const [name, slug] = modal.findAll('input')
    expect(name!.element.value).toBe('Copy of Original')
    expect(slug!.element.value).toBe('copy-of-original')
    await name!.setValue('  New Guide  ')
    expect(slug!.element.value).toBe('new-guide')
    await modal.get('button:last-child').trigger('click')
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(mutation).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      id: 'original', version: 3, name: 'New Guide', slug: 'new-guide',
    })
    expect(modal.emitted('created')).toEqual([['copy']])
  })

  it('keeps a slug override through name edits and resets it on request', async () => {
    const modal = mountModal('Document')
    const [name, slug] = modal.findAll('input')
    await slug!.setValue('Custom URL')
    await name!.setValue('Renamed Document')
    expect(slug!.element.value).toBe('custom-url')
    await modal.get('button[title="Reset to auto-generated slug"]').trigger('click')
    expect(slug!.element.value).toBe('renamed-document')
    await slug!.setValue('chosen-url')
    const submit = modal.findAll('button').find(button => button.text() === 'Duplicate')
    expect(submit).toBeDefined()
    await submit!.trigger('click')
    await flushPromises()
    expect(mutation).toHaveBeenCalledWith(expect.anything(), {
      id: 'original', version: 3, name: 'Renamed Document', slug: 'chosen-url',
    })
  })

  it('saves document edits before calling the mutation', async () => {
    let completeSave!: (saved: boolean) => void
    save.mockReturnValue(new Promise<boolean>((resolve) => { completeSave = resolve }))
    const modal = mountModal('Document', true)
    const submit = modal.get('button:last-child')
    expect(submit.text()).toBe('Save and Duplicate')
    await submit.trigger('click')

    expect(mutation).not.toHaveBeenCalled()
    expect(submit.attributes('disabled')).toBeDefined()
    completeSave(true)
    await flushPromises()
    expect(mutation).toHaveBeenCalledTimes(1)
    expect(modal.emitted('created')).toEqual([['copy']])
  })

  it('leaves the modal open when saving or duplicating fails', async () => {
    const modal = mountModal('Guide', true)
    const submit = modal.get('button:last-child')
    save.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    mutation.mockRejectedValueOnce(new Error('Collection edit access required'))

    await submit.trigger('click')
    await flushPromises()
    expect(mutation).not.toHaveBeenCalled()
    await submit.trigger('click')
    await flushPromises()
    expect(toastError).toHaveBeenCalledWith('Collection edit access required')
    expect(modal.emitted('created')).toBeUndefined()
    expect(modal.emitted('close')).toBeUndefined()
  })
})
