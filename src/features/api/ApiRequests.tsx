import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiMode } from '@/lib/api/client'
import { useDashboardInvoiceListQuery, useDashboardCreditNoteListQuery } from './queries'
import { RecordDrawer, statusBadgeTone } from './ApiOperationalPages'
import { safeVerificationUrl } from './reconciliation-contracts'
import { ZohoBooksLink } from './ZohoBooksLink'
import {
  dashboardCreditNoteQueryParamsSchema,
  dashboardInvoiceQueryParamsSchema,
  creditNoteFiscalizationStateSchema,
  invoiceFiscalizationStatusSchema,
  invoiceReconciliationStatusSchema,
  dashboardInvoiceWritebackFilterSchema,
  type DashboardInvoiceStatus,
  type DashboardInvoiceReconciliationStatus,
  type DashboardInvoiceTransmissionStatus,
  type DashboardInvoiceWritebackFilter,
  type DashboardCreditNoteState,
} from './schemas'
import './api-operational-pages.css'
import './documents.css'

function dateBoundary(value: string, end = false) {
  if (!value) return undefined
  const date = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? date.toISOString()
    : 'invalid'
}
function positiveInteger(value: string | null, fallback: number) {
  return value === null ? fallback : /^\d+$/.test(value) ? Number(value) : NaN
}
function Status({ value }: { value: string | null }) {
  return (
    <span className={`badge ${statusBadgeTone(value ?? 'unknown')}`}>{value ?? 'Unavailable'}</span>
  )
}

function transmissionDisplayValue(row: {
  transmissionStatus: string | null
  attemptCount: number
  confirmedReceiptEvidence: boolean
}) {
  if (row.attemptCount === 0 && !row.confirmedReceiptEvidence)
    return 'No transmission attempt recorded'
  return row.transmissionStatus
}

/** Persisted workflow history uses dashboard DTOs, independently of live Zoho registers. */
export function ApiRequests() {
  const [params, setParams] = useSearchParams()
  const kind = params.get('kind') === 'credit_note' ? 'credit_note' : 'invoice'
  const page = positiveInteger(params.get('page'), 1)
  const pageSize = positiveInteger(params.get('pageSize'), 25)
  const id = params.get('id')?.trim() ?? ''
  const validId = !id || /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)
  const [lookup, setLookup] = useState('')
  const search = params.get('search') ?? ''
  const [draftSearch, setDraftSearch] = useState(search)
  useEffect(() => setDraftSearch(search), [search])
  const status = params.get('status') ?? ''
  const reconciliation = params.get('reconciliationStatus') ?? ''
  const writeback = params.get('writebackStatus') ?? ''
  const transmission = params.get('transmissionStatus') ?? ''
  const dates = {
    createdFrom: dateBoundary(params.get('from') ?? ''),
    createdTo: dateBoundary(params.get('to') ?? '', true),
  }
  const common = { page, pageSize, search: search || undefined, ...dates }
  const invoiceParams = {
    ...common,
    status: status ? (status as DashboardInvoiceStatus) : undefined,
    reconciliationStatus: reconciliation
      ? (reconciliation as DashboardInvoiceReconciliationStatus)
      : undefined,
    writebackStatus: writeback ? (writeback as DashboardInvoiceWritebackFilter) : undefined,
    transmissionStatus: transmission
      ? (transmission as DashboardInvoiceTransmissionStatus)
      : undefined,
  }
  const creditNoteParams = {
    ...common,
    state: status ? (status as DashboardCreditNoteState) : undefined,
    reconciliationState: reconciliation || undefined,
    writebackState: writeback || undefined,
  }
  const validFilters =
    (!params.has('kind') || ['invoice', 'credit_note'].includes(params.get('kind')!)) &&
    (kind === 'invoice'
      ? dashboardInvoiceQueryParamsSchema.safeParse(invoiceParams).success
      : dashboardCreditNoteQueryParamsSchema.safeParse(creditNoteParams).success)
  const invoices = useDashboardInvoiceListQuery(invoiceParams, kind === 'invoice' && validFilters)
  const creditNotes = useDashboardCreditNoteListQuery(
    creditNoteParams,
    kind === 'credit_note' && validFilters,
  )
  const query = kind === 'invoice' ? invoices : creditNotes
  const rows = query.data?.items

  function update(values: Record<string, string | undefined>, resetPage = true) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (resetPage) next.delete('page')
      for (const [name, value] of Object.entries(values)) {
        if (value?.trim()) next.set(name, value.trim())
        else next.delete(name)
      }
      return next
    })
  }

  return (
    <>
      <div className="page-heading request-heading">
        <div>
          <h1>Fiscalization requests</h1>
          <p>
            Persisted invoice and credit-note execution history, confirmation evidence and
            independent Zoho writeback.
          </p>
        </div>
        <button
          className="button secondary"
          disabled={!validFilters || query.isFetching}
          onClick={() => void query.refetch()}
        >
          Refresh requests
        </button>
      </div>
      <div className="api-source-note request-scope-note">
        This history contains only requests submitted to middleware, not the complete Zoho Books
        registers. Documents never submitted to middleware are not included. Open the{' '}
        <Link to="/invoices">invoice</Link> and <Link to="/credit-notes">credit-note</Link>{' '}
        registers for source documents; availability depends on the configured middleware document
        API. A submitted request or historical attempt does not confirm a fiscal receipt. Execution
        and reconciliation statuses describe persisted workflow history, not the current physical
        G03 receipt state. <Link to="/device">View current G03 receipt state</Link>.
      </div>
      {apiMode !== 'api' && (
        <p className="api-source-note" role="status">
          Live middleware access is unavailable in demo mode. Any displayed fixtures are
          illustrative local records.
        </p>
      )}
      <section className="panel document-controls request-controls" aria-label="Request filters">
        <form
          className="document-filter-form"
          onSubmit={(event) => {
            event.preventDefault()
            update({ search: draftSearch })
          }}
        >
          <label className="document-search">
            Search requests
            <input
              type="search"
              maxLength={128}
              value={draftSearch}
              onChange={(event) => setDraftSearch(event.target.value)}
            />
          </label>
          <button className="button primary" type="submit">
            Search
          </button>
        </form>
        <div className="document-filter-grid request-filters">
          <label>
            Document type
            <select
              value={kind}
              onChange={(event) =>
                update({
                  kind: event.target.value,
                  status: undefined,
                  reconciliationStatus: undefined,
                  writebackStatus: undefined,
                  transmissionStatus: undefined,
                  id: undefined,
                })
              }
            >
              <option value="invoice">Invoice</option>
              <option value="credit_note">Credit note</option>
            </select>
          </label>
          <label>
            Status
            <select value={status} onChange={(event) => update({ status: event.target.value })}>
              <option value="">All statuses</option>
              {(kind === 'invoice'
                ? invoiceFiscalizationStatusSchema.options
                : creditNoteFiscalizationStateSchema.options
              ).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          {kind === 'invoice' && (
            <label>
              Transmission status
              <select
                value={transmission}
                onChange={(event) => update({ transmissionStatus: event.target.value })}
              >
                <option value="">All transmission states</option>
                <option value="TRANSMISSION_PENDING">TRANSMISSION_PENDING</option>
                <option value="TRANSMISSION_CONFIRMED">TRANSMISSION_CONFIRMED</option>
              </select>
            </label>
          )}
          <label>
            Reconciliation status
            {kind === 'invoice' ? (
              <select
                value={reconciliation}
                onChange={(event) => update({ reconciliationStatus: event.target.value })}
              >
                <option value="">All reconciliation states</option>
                {invoiceReconciliationStatusSchema.options.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            ) : (
              <input
                value={reconciliation}
                onChange={(event) => update({ reconciliationStatus: event.target.value })}
              />
            )}
          </label>
          <label>
            Writeback status
            {kind === 'invoice' ? (
              <select
                value={writeback}
                onChange={(event) => update({ writebackStatus: event.target.value })}
              >
                <option value="">All writeback states</option>
                {dashboardInvoiceWritebackFilterSchema.options.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            ) : (
              <input
                value={writeback}
                onChange={(event) => update({ writebackStatus: event.target.value })}
              />
            )}
          </label>
          <label>
            Created from (UTC)
            <input
              type="date"
              value={params.get('from') ?? ''}
              max={params.get('to') || undefined}
              onChange={(event) => update({ from: event.target.value })}
            />
          </label>
          <label>
            Created to (UTC)
            <input
              type="date"
              value={params.get('to') ?? ''}
              min={params.get('from') || undefined}
              onChange={(event) => update({ to: event.target.value })}
            />
          </label>
          <label>
            Rows per page
            <select value={pageSize} onChange={(event) => update({ pageSize: event.target.value })}>
              {[25, 50, 100].map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
          </label>
          <button
            className="button secondary"
            onClick={() => setParams(id ? { kind, id } : { kind })}
          >
            Clear filters
          </button>
        </div>
        <p className="api-note">
          Filters apply to the full persisted history through middleware. Credit-note reconciliation
          and writeback states retain their middleware values. History order is supplied by
          middleware.
        </p>
      </section>
      <form
        className="panel document-lookup"
        onSubmit={(event) => {
          event.preventDefault()
          if (lookup.trim()) update({ id: lookup.trim() }, false)
        }}
      >
        <label>
          Request ID
          <input required value={lookup} onChange={(event) => setLookup(event.target.value)} />
        </label>
        <button className="button secondary">Open request</button>
      </form>
      {!validId && (
        <p role="alert">
          The request ID is invalid. Enter the middleware request ID using letters, numbers,
          underscores or hyphens (maximum 128 characters).
        </p>
      )}
      {!validFilters && (
        <p role="alert">
          Request filters are invalid. Check the document type, page, page size, statuses and UTC
          date range. Clear filters to retrieve history.
        </p>
      )}
      {validFilters && query.isLoading && (
        <p role="status">Loading persisted middleware requests…</p>
      )}
      {query.isError && (
        <p role="alert">
          Request data unavailable:{' '}
          {query.error instanceof Error
            ? query.error.message
            : 'The middleware response could not be retrieved.'}{' '}
          {query.data ? 'The previous response is stale.' : ''}
        </p>
      )}
      {query.data && !query.isError && (
        <>
          <div
            className="table-scroll request-register"
            tabIndex={0}
            role="region"
            aria-label="Request history"
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return
              const region = event.currentTarget
              const maxScroll = region.scrollWidth - region.clientWidth
              if (maxScroll <= 0) return
              const step = Math.max(80, Math.round(region.clientWidth * 0.8))
              if (event.key === 'ArrowRight' && region.scrollLeft < maxScroll) {
                region.scrollLeft = Math.min(maxScroll, region.scrollLeft + step)
                event.preventDefault()
              } else if (event.key === 'ArrowLeft' && region.scrollLeft > 0) {
                region.scrollLeft = Math.max(0, region.scrollLeft - step)
                event.preventDefault()
              }
            }}
          >
            <table className="data-table api-data-table">
              <caption>
                {kind === 'invoice' ? 'Invoice' : 'Credit-note'} fiscalization requests
              </caption>
              <thead>
                <tr>
                  {[
                    'Request',
                    'Document',
                    'Customer',
                    'Submitted',
                    'Execution status',
                    'Transmission',
                    'Reconciliation',
                    'Zoho writeback',
                    'CU receipt number',
                    'KRA verification',
                    'Fiscalized at',
                    'Attempts',
                    'Latest update',
                    'Latest error',
                  ].map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows?.map((row) => (
                  <tr key={row.requestId}>
                    <td>
                      <button
                        className="button secondary request-history-id"
                        aria-label={row.requestId}
                        title={row.requestId}
                        onClick={() => update({ id: row.requestId }, false)}
                      >
                        <span className="request-history-label">{row.requestId}</span>
                      </button>
                    </td>
                    <td>
                      <div className="books-document-actions">
                        <Link
                          to={`${kind === 'invoice' ? '/invoices' : '/credit-notes'}?id=${encodeURIComponent(row.zohoDocumentId)}`}
                        >
                          {row.documentNumber ?? row.zohoDocumentId}
                        </Link>
                        <ZohoBooksLink kind={kind} zohoDocumentId={row.zohoDocumentId} />
                      </div>
                    </td>
                    <td>{row.customerName ?? 'Unavailable'}</td>
                    <td>
                      <time dateTime={row.createdAt}>
                        {new Date(row.createdAt).toLocaleString()}
                      </time>
                    </td>
                    <td>
                      <Status value={row.fiscalizationStatus} />
                    </td>
                    <td>
                      <Status value={transmissionDisplayValue(row)} />
                    </td>
                    <td>
                      <Status value={row.reconciliationStatus} />
                    </td>
                    <td>
                      <Status value={row.writebackStatus} />
                    </td>
                    <td className="document-mono">
                      {row.confirmedReceiptEvidence
                        ? (row.receiptNumber ?? 'Unavailable')
                        : 'No confirmed receipt'}
                    </td>
                    <td>
                      {row.confirmedReceiptEvidence && safeVerificationUrl(row.qrCode) ? (
                        <a
                          className="document-number"
                          href={safeVerificationUrl(row.qrCode)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                        >
                          Open persisted QR / verification
                        </a>
                      ) : (
                        'Unavailable'
                      )}
                    </td>
                    <td>
                      {row.confirmedReceiptEvidence && row.fiscalizedAt ? (
                        <time dateTime={row.fiscalizedAt}>
                          {new Date(row.fiscalizedAt).toLocaleString()}
                        </time>
                      ) : (
                        'Unavailable'
                      )}
                    </td>
                    <td>{row.attemptCount}</td>
                    <td>
                      <time dateTime={row.updatedAt}>
                        {new Date(row.updatedAt).toLocaleString()}
                      </time>
                    </td>
                    <td>
                      {row.lastError
                        ? 'Recorded error · detail omitted from this response.'
                        : 'None returned'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows?.length === 0 && <p role="status">No requests match these filters.</p>}
          <div className="api-pagination">
            <span>
              {query.data.total} matching requests - Page {query.data.page}
            </span>
            <div>
              <button
                disabled={page <= 1 || query.isFetching}
                onClick={() => update({ page: String(page - 1) }, false)}
              >
                Previous page
              </button>
              <button
                disabled={
                  query.data.page * query.data.pageSize >= query.data.total || query.isFetching
                }
                onClick={() => update({ page: String(page + 1) }, false)}
              >
                Next page
              </button>
            </div>
          </div>
        </>
      )}
      <div className="api-source-note request-scope-note">
        Fiscalization submission and retry remain outside this dashboard. Request-specific Zoho
        writeback recovery is a separate authenticated action that reuses the existing fiscalization
        evidence; retry eligibility remains with middleware.
      </div>
      {id && validId && (
        <RecordDrawer selected={{ kind, id }} onClose={() => update({ id: undefined }, false)} />
      )}
    </>
  )
}
