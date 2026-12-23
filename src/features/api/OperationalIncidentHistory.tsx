import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ApiError, apiMode, getJson } from '@/lib/api/client'
import { apiQueryKeys } from './queryKeys'
import { operationalIncidentsPage, type OperationalIncident } from './notification-contracts'
import { documentLogsPath } from './log-navigation'
import { documentRoutePath } from './document-routes'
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
const confidenceLabels = {
  CONFIRMED: 'Confirmed',
  SUSPECTED: 'Suspected',
  UNKNOWN: 'Unknown',
}
const outcomeLabels = {
  confirmed: 'Confirmed',
  uncertain: 'Uncertain — issuance and non-issuance are not established',
  not_confirmed: 'Not confirmed',
  unknown: 'Unknown',
}
const stateLabels = {
  required: 'Required',
  not_required: 'Not required',
  pending: 'Pending',
  failed: 'Failed',
  succeeded: 'Succeeded',
  unknown: 'Unknown',
}
const categoryLabels: Record<string, string> = {
  customer_pin: 'Customer PIN',
  tax_configuration: 'Tax configuration',
  hs_code: 'HS code',
  item_registration: 'Item registration',
  receipt_opening: 'Receipt opening',
  payment: 'Payment',
  receipt_closing: 'Receipt closing',
  credit_note_reference: 'Credit-note reference',
  financial_discrepancy: 'Financial discrepancy',
  device_rejection: 'Device rejection',
  device_transport: 'Device transport',
  zoho_upstream: 'Zoho service',
  fiscal_evidence: 'Fiscal evidence',
  reconciliation: 'Reconciliation',
  writeback: 'Zoho writeback',
  unknown: 'Unknown',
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
  const evidence = incident.diagnosticEvidence
  const title =
    incident.type === 'stuck_receipt'
      ? 'Fiscal receipt remains open'
      : evidence?.observedFailure === 'uncertain_attempt'
        ? 'Fiscalization outcome uncertain'
        : evidence
          ? 'Fiscalization attempt failed'
          : 'Fiscalization failed'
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
        {evidence && <span>Attempt {evidence.attemptNumber}</span>}
        <span>
          {incident.status === 'open' ? 'Open' : 'Resolved'} · Email{' '}
          {deliveryLabels[delivery.status].toLowerCase()}
        </span>
        <IncidentTimestamp value={incident.detectedAt} />
      </summary>
      <div className="incident-section">
        <h4>Incident details</h4>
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
              <dt>Device key</dt>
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
          {(evidence?.processingStage ?? incident.stage) && (
            <>
              <dt>Stage</dt>
              <dd>{evidence?.processingStage ?? incident.stage}</dd>
            </>
          )}
          {(evidence?.attemptNumber ?? incident.attemptNumber) !== undefined && (
            <>
              <dt>Attempt</dt>
              <dd>{evidence?.attemptNumber ?? incident.attemptNumber}</dd>
            </>
          )}
          {evidence?.attemptId && (
            <>
              <dt>Attempt ID</dt>
              <dd>{evidence.attemptId}</dd>
            </>
          )}
          {evidence?.category && (
            <>
              <dt>Observed category</dt>
              <dd>{categoryLabels[evidence.category]}</dd>
            </>
          )}
          {evidence && (
            <>
              <dt>Evidence confidence</dt>
              <dd>{confidenceLabels[evidence.evidenceConfidence]}</dd>
              <dt>Cause confidence</dt>
              <dd>{confidenceLabels[evidence.causeConfidence]}</dd>
              <dt>Fiscal outcome</dt>
              <dd>{outcomeLabels[evidence.fiscalOutcome]}</dd>
              <dt>Reconciliation</dt>
              <dd>{stateLabels[evidence.reconciliationState]}</dd>
              <dt>Zoho writeback</dt>
              <dd>{stateLabels[evidence.writebackState]}</dd>
              <dt>Attempt started</dt>
              <dd>
                <IncidentTimestamp value={evidence.startedAt} />
              </dd>
              <dt>Attempt completed</dt>
              <dd>
                <IncidentTimestamp value={evidence.completedAt} />
              </dd>
              {evidence.deviceResultCode !== undefined && (
                <>
                  <dt>Device result code</dt>
                  <dd>{evidence.deviceResultCode}</dd>
                </>
              )}
              {evidence.commandOutcome && (
                <>
                  <dt>Command outcome</dt>
                  <dd>
                    {evidence.commandOutcome === 'rejected'
                      ? 'Rejected'
                      : evidence.commandOutcome === 'failed_before_transmission'
                        ? 'Failed before transmission'
                        : 'Unknown'}
                  </dd>
                </>
              )}
              {evidence.originalInvoiceNumber && (
                <>
                  <dt>Original invoice</dt>
                  <dd>{evidence.originalInvoiceNumber}</dd>
                </>
              )}
              {evidence.originalZohoInvoiceId && (
                <>
                  <dt>Original Zoho invoice ID</dt>
                  <dd>{evidence.originalZohoInvoiceId}</dd>
                </>
              )}
            </>
          )}
          {evidence ? (
            <>
              <dt>Explanation</dt>
              <dd>{evidence.explanation}</dd>
              <dt>Guidance</dt>
              <dd>{evidence.guidance}</dd>
            </>
          ) : incident.errorMessage ? (
            <>
              <dt>{incident.type === 'stuck_receipt' ? 'Observation' : 'Error'}</dt>
              <dd>{incident.errorMessage}</dd>
            </>
          ) : null}
        </dl>
      </div>
      <div className="incident-section">
        <h4>Email notification</h4>
        <dl>
          <dt>Delivery status</dt>
          <dd>{deliveryLabels[delivery.status]}</dd>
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
      </div>
      <div className="incident-actions">
        {documentType && document?.zohoDocumentId && (
          <Link
            onClick={onNavigate}
            to={documentRoutePath(documentType, document.zohoDocumentId) ?? '/monitoring'}
          >
            Open {documentType === 'invoice' ? 'invoice' : 'credit note'} details
          </Link>
        )}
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
        <h3 id="incident-history-title">Operational incidents</h3>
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
        <p role="status">Operational incidents are unavailable.</p>
      ) : query.isError ? (
        <p role="alert">Operational incidents could not be loaded.</p>
      ) : !data ? (
        <p role="status">Loading operational incidents…</p>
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
