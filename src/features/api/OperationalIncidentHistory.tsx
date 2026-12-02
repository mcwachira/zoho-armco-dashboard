import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ApiError, apiMode, getJson } from '@/lib/api/client'
import { apiQueryKeys } from './queryKeys'
import { operationalIncidentsPage, type OperationalIncident } from './notification-contracts'
import { documentLogsPath } from './log-navigation'
import { ZohoBooksLink } from './ZohoBooksLink'
import './operational-incidents.css'

const pageSize = 8
const deliveryLabels = {
  pending: 'Pending',
  sent: 'Sent',
  partial: 'Partially sent',
  failed: 'Failed',
  unavailable: 'Unavailable',
}

function IncidentTimestamp({ value }: { value: string }) {
  return <time dateTime={value}>{new Date(value).toLocaleString()}</time>
}

function IncidentDetails({
  incident,
  onNavigate,
}: {
  incident: OperationalIncident
  onNavigate: () => void
}) {
  const { document, delivery } = incident
  const title =
    incident.type === 'stuck_receipt' ? 'Fiscal receipt remains open' : 'Fiscalization failed'
  const documentType = document?.type
  const requestId = document?.requestId

  return (
    <details className="incident-record">
      <summary>
        <strong>{title}</strong>
        {document && (
          <span>
            {document.type === 'invoice' ? 'Invoice' : 'Credit note'} {document.number}
          </span>
        )}
        <span>
          {incident.status === 'open' ? 'Open' : 'Resolved'} · Email{' '}
          {deliveryLabels[delivery.status].toLowerCase()}
        </span>
        <IncidentTimestamp value={incident.detectedAt} />
      </summary>
      <dl>
        {incident.resolvedAt && (
          <>
            <dt>Resolved at</dt>
            <dd>
              <IncidentTimestamp value={incident.resolvedAt} />
            </dd>
          </>
        )}
        {incident.device && (
          <>
            <dt>Device</dt>
            <dd>{incident.device}</dd>
          </>
        )}
        {incident.receiptOpen !== undefined && (
          <>
            <dt>Receipt status at detection</dt>
            <dd>{incident.receiptOpen ? 'Open' : 'Closed'}</dd>
          </>
        )}
        {requestId && (
          <>
            <dt>Request ID</dt>
            <dd>{requestId}</dd>
          </>
        )}
        {document?.zohoDocumentId && (
          <>
            <dt>Zoho document ID</dt>
            <dd>{document.zohoDocumentId}</dd>
          </>
        )}
        {incident.stage && (
          <>
            <dt>Stage</dt>
            <dd>{incident.stage}</dd>
          </>
        )}
        {incident.attemptNumber !== undefined && (
          <>
            <dt>Attempt</dt>
            <dd>{incident.attemptNumber}</dd>
          </>
        )}
        {incident.errorCode && (
          <>
            <dt>Error code</dt>
            <dd>{incident.errorCode}</dd>
          </>
        )}
        {incident.errorMessage && (
          <>
            <dt>Error</dt>
            <dd>{incident.errorMessage}</dd>
          </>
        )}
        {delivery.recipientCount !== undefined && (
          <>
            <dt>Eligible recipients</dt>
            <dd>{delivery.recipientCount}</dd>
          </>
        )}
        {delivery.sentCount !== undefined && (
          <>
            <dt>Messages sent</dt>
            <dd>{delivery.sentCount}</dd>
          </>
        )}
        {delivery.lastAttemptAt && (
          <>
            <dt>Last delivery attempt</dt>
            <dd>
              <IncidentTimestamp value={delivery.lastAttemptAt} />
            </dd>
          </>
        )}
        {delivery.error && (
          <>
            <dt>Delivery issue</dt>
            <dd>{delivery.error}</dd>
          </>
        )}
      </dl>
      <div className="incident-actions">
        {documentType && requestId && (
          <Link
            onClick={onNavigate}
            to={`/requests?${new URLSearchParams({ kind: documentType, id: requestId })}`}
          >
            Execution details
          </Link>
        )}
        {documentType && (
          <ZohoBooksLink kind={documentType} zohoDocumentId={document?.zohoDocumentId} />
        )}
        {(requestId || document?.zohoDocumentId || incident.correlationId) && (
          <Link
            onClick={onNavigate}
            to={documentLogsPath({
              requestId,
              documentType,
              documentNumber: document?.number,
              zohoDocumentId: document?.zohoDocumentId,
              correlationId: incident.correlationId,
            })}
          >
            View Logs
          </Link>
        )}
      </div>
    </details>
  )
}

export function OperationalIncidentHistory({ onNavigate }: { onNavigate: () => void }) {
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: [...apiQueryKeys.dashboard(), 'operational-incidents', { page, pageSize }],
    queryFn: ({ signal }) =>
      getJson(
        `/api/dashboard?dashboardResource=operational-incidents&page=${page}&pageSize=${pageSize}`,
        operationalIncidentsPage,
        signal,
      ),
    enabled: apiMode === 'api',
    retry: false,
    refetchInterval: false,
    refetchOnWindowFocus: false,
  })
  const unavailable =
    apiMode !== 'api' ||
    (query.error instanceof ApiError &&
      ([404, 405, 501].includes(query.error.status ?? 0) ||
        ['OPERATIONAL_INCIDENTS_UNAVAILABLE', 'UPSTREAM_UNCONFIGURED'].includes(
          query.error.code ?? '',
        )))
  const data = query.data

  return (
    <section className="incident-history" aria-labelledby="incident-history-title">
      <div className="incident-history-header">
        <h3 id="incident-history-title">Operational email history</h3>
        <button
          type="button"
          className="button button-compact secondary"
          disabled={apiMode !== 'api' || query.isFetching}
          onClick={() => void query.refetch()}
        >
          Refresh
        </button>
      </div>
      {unavailable ? (
        <p role="status">Operational email history is unavailable.</p>
      ) : query.isError ? (
        <p role="alert">Operational email history could not be loaded.</p>
      ) : !data ? (
        <p role="status">Loading operational email history…</p>
      ) : data.items.length === 0 ? (
        <p role="status">No incidents recorded on this page.</p>
      ) : (
        data.items.map((incident) => (
          <IncidentDetails key={incident.id} incident={incident} onNavigate={onNavigate} />
        ))
      )}
      {(page > 1 || (data && data.total > pageSize)) && (
        <div className="incident-actions">
          <button
            type="button"
            className="button button-compact secondary"
            disabled={page === 1 || query.isFetching}
            onClick={() => setPage(page - 1)}
          >
            Previous page
          </button>
          <span>Page {page}</span>
          <button
            type="button"
            className="button button-compact secondary"
            disabled={!data || query.isFetching || page >= 100 || page * pageSize >= data.total}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </button>
        </div>
      )}
    </section>
  )
}
