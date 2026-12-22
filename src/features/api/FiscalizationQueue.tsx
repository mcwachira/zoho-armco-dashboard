import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { ApiError, apiMode } from '@/lib/api/client'
import { useFiscalizationQueueQuery } from './queries'
import './fiscalization-queue.css'

function waitingLabel(value: number | null) {
  if (value === null) return 'Not applicable'
  if (value < 60) return `${value} sec`
  if (value < 3600) return `${Math.floor(value / 60)} min`
  if (value < 86_400) return `${Math.floor(value / 3600)} hr ${Math.floor((value % 3600) / 60)} min`
  return `${Math.floor(value / 86_400)} days ${Math.floor((value % 86_400) / 3600)} hr`
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function stateLabel(state: string) {
  if (state === 'PENDING') return 'Waiting for processing'
  if (state === 'CLAIMED') return 'Selected for processing'
  return 'Execution start recorded'
}

function errorCopy(error: unknown) {
  if (error instanceof ApiError && error.status === 404)
    return 'Queue monitoring is not available on the connected Middleware version.'
  return 'Queue monitoring is currently unavailable. Fiscalization can continue independently of this monitoring page.'
}

export function FiscalizationQueue() {
  const [page, setPage] = useStatePage()
  const queue = useFiscalizationQueueQuery({ page, pageSize: 20 })
  const snapshot = queue.data
  const unsupportedDemo = apiMode !== 'api'
  const unsupported = unsupportedDemo || queue.isError

  useEffect(() => {
    if (snapshot && page > snapshot.totalPages)
      setPage(snapshot.totalPages === 0 ? 1 : snapshot.totalPages)
  }, [page, snapshot])

  return (
    <div className="fiscalization-queue">
      <div className="page-heading api-page-heading">
        <div>
          <h1>Fiscalization Queue</h1>
          <p>
            Monitor pending invoice and credit-note fiscalization requests and their recorded queue
            states.
          </p>
        </div>
        <button
          className="button secondary"
          type="button"
          disabled={queue.isFetching || unsupportedDemo}
          onClick={() => void queue.refetch()}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {queue.isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <section className="queue-coverage" aria-label="Queue coverage">
        <strong>Durable queue visibility</strong>
        <p>
          This queue shows durably scheduled fiscalization requests. Some legacy requests may not
          appear here.
        </p>
        <details>
          <summary>About queue coverage</summary>
          <p>
            Legacy synchronous execution paths may run outside this queue. Global FIFO ordering and
            identical restart-recovery guarantees are not available for every execution path.
          </p>
        </details>
      </section>

      {snapshot && (
        <p className="queue-freshness">
          {queue.isError
            ? `Showing the last successful snapshot from ${dateLabel(snapshot.snapshotAt)}. Refresh failed; these details may be stale.`
            : queue.isFetching
              ? `Last successful snapshot ${dateLabel(snapshot.snapshotAt)}. Refresh in progress.`
              : `Last successful refresh ${dateLabel(snapshot.snapshotAt)}.`}
        </p>
      )}

      {unsupported && !snapshot && (
        <section className="panel queue-unavailable" role="alert">
          <AlertCircle size={20} aria-hidden="true" />
          <div>
            <h2>
              {unsupportedDemo
                ? 'Queue monitoring is unavailable in demo mode.'
                : 'Queue monitoring is unavailable.'}
            </h2>
            {!unsupportedDemo && <p>{errorCopy(queue.error)}</p>}
            {unsupportedDemo && (
              <p>No sample queue results are substituted for live Middleware data.</p>
            )}
            {apiMode === 'api' && (
              <button
                className="button secondary"
                type="button"
                onClick={() => void queue.refetch()}
                disabled={queue.isFetching}
              >
                Refresh queue status
              </button>
            )}
          </div>
        </section>
      )}

      {queue.isPending && !snapshot && !unsupportedDemo && (
        <div className="queue-summary" aria-label="Loading queue summary" aria-busy="true">
          {Array.from({ length: 5 }, (_, index) => (
            <div className="panel queue-skeleton" key={index} />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          <section className="queue-summary" aria-label="Fiscalization queue summary">
            <Summary label="Queue records" value={snapshot.counts.total} />
            <Summary label="Invoices" value={snapshot.counts.pendingInvoices} />
            <Summary label="Credit notes" value={snapshot.counts.pendingCreditNotes} />
            <Summary label="Claimed" value={snapshot.counts.claimed} />
            <Summary
              label="Persisted executing or uncertain"
              value={snapshot.counts.executionInProgressOrUncertain}
            />
          </section>
          <div className="queue-signals">
            <span>
              <b>Worker availability:</b> Unknown
            </span>
            <span>
              <b>Live execution:</b> Unavailable
            </span>
            <span>
              <b>Queue position:</b> Unavailable; no global position is reported
            </span>
          </div>
          {snapshot.counts.total === 0 && snapshot.items.length === 0 ? (
            <section className="panel queue-empty">
              <h2>No pending requests in the durable queue.</h2>
              <p>
                This does not describe legacy requests that are outside durable queue visibility.
              </p>
            </section>
          ) : (
            <section className="panel api-panel">
              <div className="panel-heading queue-table-heading">
                <div>
                  <h2>Scheduled requests</h2>
                  <p>
                    Page {snapshot.page} of {Math.max(snapshot.totalPages, 1)} ·{' '}
                    {snapshot.counts.total} queue records
                  </p>
                </div>
              </div>
              <div
                className="table-scroll queue-table-scroll"
                role="region"
                tabIndex={0}
                aria-label="Scrollable fiscalization queue"
              >
                <table className="data-table api-data-table queue-table">
                  <thead>
                    <tr>
                      <th scope="col">Document</th>
                      <th scope="col">Recorded state</th>
                      <th scope="col">Accepted</th>
                      <th scope="col">Waiting</th>
                      <th scope="col">Attempts</th>
                      <th scope="col">Outcome</th>
                      <th scope="col">Request history</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.items.map((item) => {
                      const kind = item.documentType === 'invoice' ? 'invoice' : 'credit_note'
                      const documentPath =
                        item.documentType === 'invoice' ? '/invoices' : '/credit-notes'
                      return (
                        <tr key={`${kind}:${item.requestId}`}>
                          <th scope="row" className="queue-document">
                            <span className="badge neutral">
                              {item.documentType === 'invoice' ? 'Invoice' : 'Credit note'}
                            </span>
                            <Link
                              to={`${documentPath}?id=${encodeURIComponent(item.zohoDocumentId)}`}
                            >
                              {item.documentNumber ?? item.zohoDocumentId}
                            </Link>
                            <small className="mono" title={item.requestId}>
                              Request {item.requestId}
                            </small>
                          </th>
                          <td>
                            <span
                              className={`badge ${item.queueState === 'PENDING' ? 'warn' : 'neutral'}`}
                            >
                              {stateLabel(item.queueState)}
                            </span>
                          </td>
                          <td>{dateLabel(item.acceptedAt)}</td>
                          <td>{waitingLabel(item.waitingSeconds)}</td>
                          <td>{item.attemptCount}</td>
                          <td>{item.outcomeVisibility.toLowerCase().replaceAll('_', ' ')}</td>
                          <td>
                            <Link
                              to={`/requests?kind=${kind}&id=${encodeURIComponent(item.requestId)}`}
                            >
                              View history
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="queue-pagination">
                <span>
                  Page {snapshot.page} of {Math.max(snapshot.totalPages, 1)}
                </span>
                <button
                  className="button secondary"
                  type="button"
                  disabled={snapshot.page <= 1 || queue.isFetching}
                  onClick={() => setPage(snapshot.page - 1)}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  Previous
                </button>
                <button
                  className="button secondary"
                  type="button"
                  disabled={snapshot.page >= snapshot.totalPages || queue.isFetching}
                  onClick={() => setPage(snapshot.page + 1)}
                >
                  Next
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <section className="panel queue-summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </section>
  )
}

function useStatePage() {
  const [page, setPage] = useState(1)
  return [page, (next: number) => setPage(Math.min(100, Math.max(1, next)))] as const
}
