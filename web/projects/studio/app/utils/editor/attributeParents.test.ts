import { describe, it, expect } from 'vitest'
import { attributeParentIds, connectedParentIds, diffAttributeParents } from './attributeParents'

function attribute(overrides: Record<string, unknown>) {
  return { type: 'COLLECTION', list: true, collections: [], collection: null, ...overrides } as never
}

describe('attributeParentIds', () => {
  it('collects ids from list and single collection attributes only', () => {
    const ids = attributeParentIds(new Map([
      ['contributors', attribute({ collections: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] })],
      ['series', attribute({ list: false, collection: { id: 'c', name: 'C' } })],
      ['empty', attribute({ list: false })],
      ['pdf', attribute({ type: 'METADATA', collections: [{ id: 'x', name: 'X' }] })],
    ]))
    expect([...ids]).toEqual(['a', 'b', 'c'])
  })
})

describe('connectedParentIds', () => {
  it('leaves out a pick that was never saved', () => {
    expect([...connectedParentIds(new Set(['a', 'unsaved']), ['a', 'act-1'])]).toEqual(['a'])
  })
})

describe('diffAttributeParents', () => {
  const diff = (picked: string[], connected: string[], parents: string[]) =>
    diffAttributeParents(new Set(picked), new Set(connected), parents)

  it('adds newly picked collections and removes ones taken out', () => {
    expect(diff(['b', 'c'], ['a', 'b'], ['a', 'b'])).toEqual({ add: ['c'], remove: ['a'] })
  })

  it('changes nothing when the fields were not touched', () => {
    expect(diff(['a'], ['a'], ['a', 'act-1'])).toEqual({ add: [], remove: [] })
  })

  it('keeps a parent that no field was showing', () => {
    expect(diff([], [], ['act-1'])).toEqual({ add: [], remove: [] })
  })

  it('does not restore a parent removed on the Parents tab', () => {
    expect(diff(['a'], ['a'], [])).toEqual({ add: [], remove: [] })
  })

  it('adds a pick left unsaved in an earlier session', () => {
    expect(diff(['a'], [], [])).toEqual({ add: ['a'], remove: [] })
  })
})
