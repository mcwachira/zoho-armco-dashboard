import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { apiMode, reconcileFiscalization } from '@/lib/api/client'
import { useAuth } from '@/lib/auth/AuthProvider'
import { manualReconciliationSchema } from './manual-reconciliation-contract'
import { invalidateRecoveryQueries, recoveryAction, type RecoveryRequest } from './manual-recovery'

export function ManualReconciliation({
  request,
  linkWriteback = false,
}: {
  request: RecoveryRequest
  linkWriteback?: boolean
}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const action = recoveryAction(request)
  const mutationKey = ['manual-reconciliation', request.documentType, request.requestId]
  const isPending = useIsMutating({ mutationKey, exact: true }) > 0
  const mutation = useMutation({
    mutationKey,
    retry: false,
    mutationFn: async (requestId: string) => {
      const result = await reconcileFiscalization(
        request.documentType === 'invoice' ? 'invoice' : 'credit-note',
        requestId,
        manualReconciliationSchema,
      )
      if (result.requestId !== requestId || result.documentType !== request.documentType)
        throw new Error('The reconciliation response did not match this request.')
      return result
    },
    onSuccess: (result) => {
      const description = result.message
      if (!result.confirmedReceiptEvidence)
        toast.warning('Receipt evidence remains unconfirmed', { description })
      else if (result.writebackStatus === 'succeeded')
        toast.success('Zoho writeback completed', { description })
      else if (result.writebackStatus === 'failed')
        toast.warning('Receipt evidence confirmed. Zoho writeback failed.', { description })
      else if (result.writebackStatus === 'outcome_unknown')
        toast.warning('Receipt evidence confirmed. Zoho writeback outcome is unknown.', {
          description,
        })
      else if (['in_progress', 'pending'].includes(result.writebackStatus))
        toast.info('Receipt evidence confirmed. Zoho writeback pending.', { description })
      else
        toast.info('Receipt evidence confirmed. Zoho writeback has not been attempted.', {
          description,
        })
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => invalidateRecoveryQueries(queryClient),
  })

  if (
    apiMode !== 'api' ||
    !request.requestId ||
    (user?.role !== 'admin' && user?.role !== 'operator')
  )
    return null

  if (linkWriteback && action === 'writeback') {
    return (
      <Link
        className="button button-ghost button-compact"
        to={`/requests?${new URLSearchParams({ kind: request.documentType, id: request.requestId })}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        Zoho writeback recovery
      </Link>
    )
  }

  if (action !== 'reconcile' && !isPending) return null
  return (
    <button
      type="button"
      className="button button-ghost button-compact"
      disabled={isPending}
      aria-busy={isPending}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        if (request.requestId && !queryClient.isMutating({ mutationKey, exact: true }))
          mutation.mutate(request.requestId)
      }}
    >
      {isPending ? 'Reconciling…' : 'Reconcile'}
    </button>
  )
}
