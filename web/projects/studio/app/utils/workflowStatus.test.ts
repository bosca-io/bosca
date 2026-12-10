import { describe, it, expect } from 'vitest'
import { getListStatus, getWorkflowBadge, getWorkflowState, PENDING_STATUS_COLOR, WORKFLOW_STATUS } from './workflowStatus'

describe('workflowStatus', () => {
  describe('WORKFLOW_STATUS', () => {
    it('contains all standard states', () => {
      expect(WORKFLOW_STATUS).toHaveProperty('draft')
      expect(WORKFLOW_STATUS).toHaveProperty('review')
      expect(WORKFLOW_STATUS).toHaveProperty('translate')
      expect(WORKFLOW_STATUS).toHaveProperty('scheduled')
      expect(WORKFLOW_STATUS).toHaveProperty('published')
      expect(WORKFLOW_STATUS).toHaveProperty('archived')
    })

    it('each entry has label and color', () => {
      for (const [, v] of Object.entries(WORKFLOW_STATUS)) {
        expect(v).toHaveProperty('label')
        expect(v).toHaveProperty('color')
        expect(v.color).toMatch(/^#/)
      }
    })
  })

  describe('getWorkflowBadge', () => {
    it('returns known state badge', () => {
      expect(getWorkflowBadge('published')).toEqual({ label: 'Published', color: '#2a9d6e' })
    })

    it('falls back for unknown state', () => {
      const badge = getWorkflowBadge('unknown')
      expect(badge.label).toBe('unknown')
      expect(badge.color).toBe('#6c7388')
    })
  })

  describe('getWorkflowState', () => {
    it('returns pending state when present', () => {
      expect(getWorkflowState({ state: 'draft', pending: 'review' })).toBe('review')
    })

    it('returns current state when no pending', () => {
      expect(getWorkflowState({ state: 'published', pending: null })).toBe('published')
    })

    it('returns draft for null workflow', () => {
      expect(getWorkflowState(null)).toBe('draft')
    })

    it('returns draft for undefined workflow', () => {
      expect(getWorkflowState(undefined)).toBe('draft')
    })
  })

  describe('getListStatus', () => {
    const statuses: Record<string, [string, string]> = {
      draft: ['Draft', '#6c7388'],
      published: ['Published', '#34d99a'],
    }

    it('shows the state the item is in', () => {
      expect(getListStatus({ state: 'published', pending: null }, statuses)).toEqual(['Published', '#34d99a'])
      expect(getListStatus({ state: 'draft' }, statuses)).toEqual(['Draft', '#6c7388'])
    })

    it('shows an item waiting to be published as pending, not as published', () => {
      expect(getListStatus({ state: 'draft', pending: 'published' }, statuses))
        .toEqual(['Pending: Published', PENDING_STATUS_COLOR])
    })

    it('names a pending state the list has no label for by its id', () => {
      expect(getListStatus({ state: 'draft', pending: 'advertised' }, statuses))
        .toEqual(['Pending: advertised', PENDING_STATUS_COLOR])
    })

    it('falls back to draft for a missing workflow or an unknown state', () => {
      expect(getListStatus(null, statuses)).toEqual(['Draft', '#6c7388'])
      expect(getListStatus({ state: 'unknown' }, statuses)).toEqual(['Draft', '#6c7388'])
    })
  })
})
