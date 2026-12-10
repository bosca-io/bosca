export const WORKFLOW_STATUS: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: '#6c7388' },
  review: { label: 'Review', color: '#5ec5ff' },
  translate: { label: 'Translation', color: '#ffb547' },
  scheduled: { label: 'Scheduled', color: '#a78bff' },
  published: { label: 'Published', color: '#2a9d6e' },
  archived: { label: 'Archived', color: '#3a4256' },
}

export function getWorkflowBadge(state: string): { label: string; color: string } {
  return WORKFLOW_STATUS[state] ?? { label: state, color: '#6c7388' }
}

export function getWorkflowState(workflow: { state: string; pending?: string | null } | null | undefined): string {
  if (!workflow) return 'draft'
  return workflow.pending ?? workflow.state ?? 'draft'
}

/** Colour of a state an item is waiting to move to, as in the editor sidebar. */
export const PENDING_STATUS_COLOR = 'var(--warn)'

/**
 * The label and colour a list shows for an item.
 *
 * `pending` names a state the item is waiting to reach: a publish set for a
 * future date leaves the item a draft, pending `published`, until that date.
 * Such an item is shown as pending, the way its editor shows it, rather than
 * as the state it has yet to reach.
 */
export function getListStatus(
  workflow: { state?: string | null; pending?: string | null } | null | undefined,
  statuses: Record<string, [string, string]>,
): [string, string] {
  const pending = workflow?.pending
  if (pending) return [`Pending: ${statuses[pending]?.[0] ?? pending}`, PENDING_STATUS_COLOR]
  return statuses[workflow?.state ?? 'draft'] ?? statuses.draft!
}
