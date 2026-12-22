import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth/AuthProvider'
import { apiMode, getWritebackRecovery, retryWritebackRecovery } from '@/lib/api/client'
import { invalidateRecoveryQueries } from './manual-recovery'
import {
  creditNoteWritebackReadSchema,
  invoiceWritebackReadSchema,
  writebackRecoverySchema,
  type WritebackRead,
  type WritebackRecovery,
} from './writeback-recovery-contracts'

type Kind = 'invoice' | 'credit-note'

function timestamp(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString() : 'Not reported'
}

function lastError(value: WritebackRecovery['lastError']) {
  if (!value) return 'None reported'
  return typeof value === 'string'
    ? value
    : [value.code, value.category, value.message].filter(Boolean).join(': ')
}

export function WritebackRecovery({ kind, requestId }: { kind: Kind; requestId: string }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const queryKey = ['writeback-recovery', kind, requestId]
  const readSchema = kind === 'invoice' ? invoiceWritebackReadSchema : creditNoteWritebackReadSchema
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      getWritebackRecovery<WritebackRead>(kind, requestId, readSchema, signal),
    enabled: apiMode === 'api' && Boolean(requestId),
    retry: false,
    refetchInterval: false,
  })
  const mutation = useMutation({
    mutationFn: () => retryWritebackRecovery(kind, requestId, writebackRecoverySchema),
    retry: false,
    onSuccess: (result) => {
      queryClient.setQueryData(queryKey, result)
      if (result.status === 'succeeded') toast.success('Zoho writeback completed.')
      else if (result.status === 'failed') toast.error('Zoho writeback failed.')
      else if (result.status === 'outcome_unknown')
        toast.warning('Zoho writeback outcome is unknown.')
      else toast.info('Zoho writeback is pending.')
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Zoho writeback recovery failed.')
    },
    onSettled: () => invalidateRecoveryQueries(queryClient),
  })

  const current = query.data
  const inProgress = current?.status === 'in_progress'
  const succeeded = current?.status === 'succeeded'
  const canRetry = ['failed', 'outcome_unknown', 'pending'].includes(current?.status ?? '')
  const notEligible = current?.status === 'not_eligible'
  const authorized = user?.role === 'admin' || user?.role === 'operator'
  const errorText = query.error instanceof Error ? query.error.message : null
  const configurationRequired =
    /config|unconfigured/i.test(
      current && 'errorCategory' in current ? (current.errorCategory ?? '') : '',
    ) ||
    [query.error, mutation.error].some((error) =>
      /config|unconfigured/i.test(
        `${error instanceof Error ? error.message : ''} ${
          error && typeof error === 'object' && 'code' in error ? error.code : ''
        }`,
      ),
    )
  const writtenFieldCount =
    current && 'fieldsWritten' in current && typeof current.fieldsWritten === 'number'
      ? current.fieldsWritten
      : null
  const writtenFieldNames = current
    ? [
        ...('fieldsWritten' in current && Array.isArray(current.fieldsWritten)
          ? current.fieldsWritten
          : []),
        ...('updatedFields' in current ? (current.updatedFields ?? []) : []),
        ...('writtenCustomFieldIds' in current ? (current.writtenCustomFieldIds ?? []) : []),
      ]
    : []

  return (
    <section className="writeback-recovery" aria-label={`${kind} Zoho writeback recovery`}>
      <div className="writeback-recovery-heading">
        <strong>Request-specific writeback status</strong>
        <button
          className="button button-ghost button-compact"
          type="button"
          disabled={apiMode !== 'api' || query.isFetching || mutation.isPending}
          onClick={() => void query.refetch()}
          aria-label="Refresh writeback status"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>
      {apiMode !== 'api' && <p role="status">Live writeback status is unavailable in demo mode.</p>}
      {query.isLoading && <p role="status">Loading request-specific writeback status…</p>}
      {errorText && (
        <p role="alert">
          {errorText}
          {current && ' The last validated status remains displayed.'}
        </p>
      )}
      {configurationRequired && (
        <p role="status">
          Correct the dashboard or gateway configuration before expecting another successful
          writeback attempt.
        </p>
      )}
      {current && (
        <>
          <dl className="writeback-recovery-fields">
            <div>
              <dt>Status</dt>
              <dd>
                <span
                  className={`badge ${succeeded ? 'success' : inProgress ? 'warning' : 'neutral'}`}
                >
                  {current.status.replaceAll('_', ' ')}
                </span>
              </dd>
            </div>
            <div>
              <dt>Fiscalization request</dt>
              <dd>{current.requestId}</dd>
            </div>
            <div>
              <dt>Retry count</dt>
              <dd>
                {'retryCount' in current ? (current.retryCount ?? 'Not reported') : 'Not reported'}
              </dd>
            </div>
            <div>
              <dt>Last attempt</dt>
              <dd>{timestamp('lastAttemptAt' in current ? current.lastAttemptAt : undefined)}</dd>
            </div>
            <div>
              <dt>Next retry</dt>
              <dd>{timestamp('nextRetryAt' in current ? current.nextRetryAt : undefined)}</dd>
            </div>
            <div>
              <dt>Last error</dt>
              <dd>{lastError('lastError' in current ? current.lastError : undefined)}</dd>
            </div>
            <div>
              <dt>Error category</dt>
              <dd>
                {'errorCategory' in current
                  ? (current.errorCategory ?? 'Not reported')
                  : 'Not reported'}
              </dd>
            </div>
            <div>
              <dt>Technical error detail</dt>
              <dd>
                {'errorDetails' in current
                  ? (current.errorDetails ?? 'Not reported')
                  : 'Not reported'}
              </dd>
            </div>
            <div>
              <dt>Manual attention</dt>
              <dd>
                {('manualInterventionRequired' in current && current.manualInterventionRequired) ||
                ('manualAttentionRequired' in current && current.manualAttentionRequired)
                  ? 'Required'
                  : 'No'}
              </dd>
            </div>
            <div>
              <dt>Correlation ID</dt>
              <dd>
                {'correlationId' in current
                  ? (current.correlationId ?? 'Not reported')
                  : 'Not reported'}
              </dd>
            </div>
            <div>
              <dt>Fields written</dt>
              <dd>{writtenFieldCount ?? (writtenFieldNames.length || 'Not reported')}</dd>
            </div>
            <div>
              <dt>Written field names</dt>
              <dd>{writtenFieldNames.join(', ') || 'Not available'}</dd>
            </div>
            <div>
              <dt>Fields remaining</dt>
              <dd>
                {'fieldsRemaining' in current && typeof current.fieldsRemaining === 'number'
                  ? current.fieldsRemaining
                  : 'remainingFields' in current
                    ? current.remainingFields?.join(', ') || 'Not reported'
                    : 'Not reported'}
              </dd>
            </div>
          </dl>
          {notEligible && 'reason' in current && (
            <p role="status">
              No writeback operation is eligible for this request. {current.reason}
            </p>
          )}
          {inProgress && <p role="status">A writeback operation is already in progress.</p>}
          {succeeded && <p role="status">Zoho writeback has succeeded.</p>}
          {mutation.isError && (
            <p role="alert">
              {mutation.error instanceof Error
                ? mutation.error.message
                : 'The gateway did not confirm this recovery request.'}
            </p>
          )}
        </>
      )}
      {!query.isLoading && !current && !errorText && (
        <p role="status">No request-specific writeback status was returned.</p>
      )}
      {authorized && canRetry && !inProgress && !succeeded && (
        <button
          className="button secondary"
          type="button"
          disabled={mutation.isPending || query.isFetching}
          onClick={() => setConfirming(true)}
        >
          {mutation.isPending ? 'Requesting recovery…' : 'Retry Zoho Writeback'}
        </button>
      )}
      {confirming && (
        <div className="g03-dialog-backdrop">
          <section
            className="panel g03-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`writeback-retry-title-${requestId}`}
            aria-describedby={`writeback-retry-description-${requestId}`}
          >
            <h3 id={`writeback-retry-title-${requestId}`}>Retry Zoho writeback?</h3>
            <p id={`writeback-retry-description-${requestId}`}>
              This calls only the {kind === 'invoice' ? 'invoice' : 'credit-note'} writeback
              recovery route for request {requestId}. Middleware will reuse its existing
              fiscalization evidence. No new fiscalization submission or G03 receipt will be issued.
            </p>
            <div className="document-page-buttons">
              <button
                className="button secondary"
                type="button"
                disabled={mutation.isPending}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
              <button
                className="button primary"
                type="button"
                disabled={mutation.isPending}
                onClick={() => {
                  setConfirming(false)
                  mutation.mutate()
                }}
              >
                {mutation.isPending ? 'Requesting…' : 'Confirm retry'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
