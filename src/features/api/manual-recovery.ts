import type { QueryClient } from '@tanstack/react-query'
import { apiQueryKeys } from './queryKeys'

export type RecoveryRequest = {
  requestId?: string | null
  documentType: 'invoice' | 'credit_note'
  fiscalizationStatus?: string | null
  reconciliationStatus?: string | null
  confirmedReceiptEvidence?: boolean | null
  writebackStatus?: string | null
}

const normalize = (value?: string | null) =>
  value
    ?.trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')

const dashboardRecoveryResources = new Set([
  'invoice',
  'invoices',
  'credit-note',
  'credit-notes',
  'documents',
  'document-detail',
  'reconciliation',
  'writeback',
  'writebacks',
  'operations',
  'overview',
])

export function invalidateRecoveryQueries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey }) =>
      ['writeback-recovery', 'dashboard-documents', 'dashboard-document-detail'].includes(
        String(queryKey[0]),
      ) ||
      (queryKey[0] === 'middleware' &&
        (queryKey[1] === 'writeback-operations' ||
          (queryKey[1] === 'operation-family' &&
            ['reconciliation', 'operations'].includes(String(queryKey[2]))))) ||
      (queryKey[0] === apiQueryKeys.dashboard()[0] &&
        queryKey[1] === apiQueryKeys.dashboard()[1] &&
        dashboardRecoveryResources.has(String(queryKey[2]))),
  })
}

export function recoveryAction(request: RecoveryRequest) {
  if (!request.requestId || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(request.requestId)) return
  if (request.confirmedReceiptEvidence) {
    const writeback = normalize(request.writebackStatus)
    if (writeback && ['pending', 'failed', 'outcome_unknown', 'not_attempted'].includes(writeback))
      return 'writeback'
    return
  }
  if (
    [request.fiscalizationStatus, request.reconciliationStatus].some(
      (status) => normalize(status) === 'reconciliation_required',
    )
  )
    return 'reconcile'
}
