import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
      stubs: {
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
  it('duplicates the selected guide version using only its proposed name', async () => {
    const modal = mountModal('Guide')
    const input = modal.get('input')
    expect(input.element.value).toBe('Copy of Original')
    await input.setValue('  New Guide  ')
    await modal.get('button:last-child').trigger('click')
    await flushPromises()

    expect(save).not.toHaveBeenCalled()
    expect(mutation).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      id: 'original', version: 3, name: 'New Guide',
    })
    expect(modal.emitted('created')).toEqual([['copy']])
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
