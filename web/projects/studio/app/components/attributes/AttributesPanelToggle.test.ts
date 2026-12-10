import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import AttributesPanelToggle from './AttributesPanelToggle.vue'

const tweaks = ref({ showAttributes: true })
const setTweak = vi.fn((key: 'showAttributes', value: boolean) => { tweaks.value[key] = value })
vi.stubGlobal('useTweaks', () => ({ tweaks, setTweak }))

const stubs = {
  ClientOnly: { template: '<div><slot /></div>' },
  Icon: { template: '<i :data-icon="name" />', props: ['name', 'size', 'color'] },
}

describe('AttributesPanelToggle', () => {
  beforeEach(() => {
    tweaks.value.showAttributes = true
    setTweak.mockClear()
  })

  it('hides the panel, then offers to show it again', async () => {
    const button = mount(AttributesPanelToggle, { global: { stubs } }).get('button')
    const icon = () => button.get('i').attributes('data-icon')
    expect(button.attributes('title')).toBe('Hide attributes')
    expect(icon()).toBe('panel-right-close')

    await button.trigger('click')
    expect(setTweak).toHaveBeenCalledWith('showAttributes', false)
    expect(button.attributes('title')).toBe('Show attributes')
    expect(icon()).toBe('panel-right-open')

    await button.trigger('click')
    expect(setTweak).toHaveBeenLastCalledWith('showAttributes', true)
  })
})
