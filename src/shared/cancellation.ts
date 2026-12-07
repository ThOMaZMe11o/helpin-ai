export const CANCELLATION_REASONS = [
  { id: 'price', label: 'O preço está alto' },
  { id: 'low_usage', label: 'Estou usando pouco o app' },
  { id: 'missing_features', label: 'Faltam recursos de que preciso' },
  { id: 'technical_issues', label: 'Tive problemas técnicos' },
  { id: 'other', label: 'Outro' }
] as const

export const MIN_CANCELLATION_DETAILS_LENGTH = 10
export type CancellationReason = (typeof CANCELLATION_REASONS)[number]['id']
export type CancellationFeedback = { reason: CancellationReason; details: string | null }

export function cancellationDetailsLength(value: string): number {
  return Array.from(value.trim()).length
}

export function readCancellationFeedback(value: unknown): CancellationFeedback | null {
  if (!value || typeof value !== 'object' || !('reason' in value)) return null

  const { reason } = value
  const option = CANCELLATION_REASONS.find(({ id }) => id === reason)
  if (!option) return null
  if (option.id !== 'other') return { reason: option.id, details: null }

  if (!('details' in value) || typeof value.details !== 'string' ||
    cancellationDetailsLength(value.details) < MIN_CANCELLATION_DETAILS_LENGTH) return null
  return { reason: 'other', details: value.details.trim() }
}
