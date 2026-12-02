import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError, apiMode } from '@/lib/api/client'
import { dashboardLogsQuerySchema, type DashboardLogEntry } from './log-contracts'
import { logDocumentParams, operationalLogsId } from './log-navigation'
import { useDashboardLogsQuery } from './queries'
import './api-operational-pages.css'

const services = { middleware: 'Middleware', gateway: 'Gateway' }
const levels = { error: 'Error', warning: 'Warning', info: 'Info', debug: 'Debug' }
const documentLabels = {
  requestId: 'Fiscalization request ID',
  zohoDocumentId: 'Zoho document ID',
  correlationId: 'Correlation ID',
  documentType: 'Document type',
  documentNumber: 'Document number',
}
type Scope = Partial<Record<keyof typeof logDocumentParams, string>>
const entries = <T extends Record<string, string>>(record: T) =>
  Object.entries(record) as Array<[keyof T, string]>

export function ApiOperationalLogs() {
  const location = useLocation()
  const section = useRef<HTMLElement>(null)
  const params = new URLSearchParams(location.search)
  const scope = Object.fromEntries(
    entries(logDocumentParams).flatMap(([name, parameter]) => {
      const value = params.get(parameter)
      return value ? [[name, value]] : []
    }),
  ) as Scope
  useEffect(() => {
    if (location.hash === `#${operationalLogsId}`) {
      section.current?.scrollIntoView?.({ block: 'start' })
      section.current?.focus({ preventScroll: true })
    }
  }, [location.hash, location.search])

  return (
    <section
      id={operationalLogsId}
      className="panel api-panel api-operational-logs"
      aria-labelledby="operational-logs-title"
      ref={section}
      tabIndex={-1}
    >
      <div className="panel-body">
        <h2 id="operational-logs-title">Middleware and Gateway logs</h2>
        <OperationalLogViewer key={JSON.stringify(scope)} scope={scope} />
      </div>
    </section>
  )
}

function utcDay(date: Date) {
  return date.toISOString().slice(0, 10)
}

function dateBoundary(value: string, end = false) {
  return `${value}T${end ? '23:59:59.999' : '00:00:00.000'}Z`
}

function OperationalLogViewer({ scope }: { scope: Scope }) {
  const [filters, setFilters] = useState(() => {
    const now = new Date()
    return {
      service: '',
      level: '',
      search: '',
      from: utcDay(new Date(now.getTime() - 86_400_000)),
      to: utcDay(now),
    }
  })
  const [draft, setDraft] = useState(filters)
  const [cursors, setCursors] = useState<string[]>([])
  const [autoRefresh, setAutoRefresh] = useState(false)
  const parsed = dashboardLogsQuerySchema.safeParse({
    ...scope,
    service: filters.service || undefined,
    level: filters.level || undefined,
    search: filters.search.trim() || undefined,
    from: dateBoundary(filters.from),
    to: dateBoundary(filters.to, true),
    cursor: cursors.at(-1),
  })
  const query = useDashboardLogsQuery(parsed.data, autoRefresh && cursors.length === 0)
  const unavailable =
    apiMode !== 'api' ||
    (query.error instanceof ApiError &&
      ([404, 501].includes(query.error.status ?? 0) || query.error.code === 'LOGS_UNAVAILABLE'))
  const nextCursor = query.data?.nextCursor
  const hasScope = Object.keys(scope).length > 0

  useEffect(() => {
    if (!autoRefresh) return
    const timeout = window.setTimeout(() => setAutoRefresh(false), 5 * 60_000)
    return () => window.clearTimeout(timeout)
  }, [autoRefresh])

  return (
    <>
      {hasScope && (
        <div className="api-source-note">
          <dl>
            {entries(documentLabels).map(
              ([key, label]) =>
                scope[key] && (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{scope[key]}</dd>
                  </div>
                ),
            )}
          </dl>
          <Link className="panel-link" to={`/events#${operationalLogsId}`}>
            Clear document filters
          </Link>
        </div>
      )}
      <form
        className="api-source-note api-request-controls logs-filters"
        onSubmit={(event) => {
          event.preventDefault()
          setFilters(draft)
          setCursors([])
        }}
      >
        <label>
          Service
          <select
            value={draft.service}
            onChange={(event) => setDraft({ ...draft, service: event.target.value })}
          >
            <option value="">All services</option>
            {entries(services).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Severity
          <select
            value={draft.level}
            onChange={(event) => setDraft({ ...draft, level: event.target.value })}
          >
            <option value="">All severities</option>
            {entries(levels).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search logs
          <input
            type="search"
            value={draft.search}
            maxLength={128}
            onChange={(event) => setDraft({ ...draft, search: event.target.value })}
          />
        </label>
        <label>
          From (UTC)
          <input
            type="date"
            required
            value={draft.from}
            max={draft.to}
            onChange={(event) => setDraft({ ...draft, from: event.target.value })}
          />
        </label>
        <label>
          To (UTC)
          <input
            type="date"
            required
            value={draft.to}
            min={draft.from}
            onChange={(event) => setDraft({ ...draft, to: event.target.value })}
          />
        </label>
        <button className="button secondary">Apply log filters</button>
      </form>
      <div className="logs-actions">
        <button
          className="button secondary"
          disabled={apiMode !== 'api' || !parsed.success || query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching && query.data ? 'Refreshing logs…' : 'Refresh logs'}
        </button>
        <button
          className="button secondary"
          disabled={query.isError || !query.data?.items.length}
          onClick={() => query.data && exportLogs(query.data.items)}
        >
          Export loaded logs
        </button>
        <label>
          <input
            type="checkbox"
            checked={autoRefresh}
            disabled={unavailable || !parsed.success || cursors.length > 0}
            onChange={(event) => setAutoRefresh(event.target.checked)}
          />{' '}
          Auto-refresh first page for five minutes
        </label>
      </div>
      {!parsed.success ? (
        <p role="alert">
          Check the document filters and choose an ordered date range of at most 31 days.
        </p>
      ) : unavailable ? (
        <p className="api-note" role="status">
          {apiMode !== 'api'
            ? 'Operational logs are unavailable in demo mode.'
            : 'Operational logs are unavailable through the Gateway.'}
        </p>
      ) : query.isPending ? (
        <p role="status">Loading operational logs…</p>
      ) : query.isError ? (
        <p className="api-error-evidence" role="alert">
          Could not load operational logs. {query.error.message}
        </p>
      ) : query.data.items.length ? (
        <ul className="logs-list">
          {query.data.items.map((entry, index) => (
            <li key={`${entry.service}-${entry.timestamp}-${index}`}>
              <LogRecord entry={entry} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="api-note" role="status">
          No operational logs match these filters.
        </p>
      )}
      {(cursors.length > 0 || nextCursor) && (
        <div className="api-pagination">
          <span>Page {cursors.length + 1}</span>
          <div>
            <button
              className="button secondary"
              disabled={!cursors.length || query.isFetching}
              onClick={() => setCursors(cursors.slice(0, -1))}
            >
              Previous log page
            </button>
            <button
              className="button secondary"
              disabled={
                !nextCursor || cursors.includes(nextCursor) || query.isFetching || query.isError
              }
              onClick={() => nextCursor && setCursors([...cursors, nextCursor])}
            >
              Next log page
            </button>
          </div>
        </div>
      )}
    </>
  )
}

function LogRecord({ entry }: { entry: DashboardLogEntry }) {
  const details = [
    ...entries(documentLabels).map(([key, label]) => [label, entry[key]] as const),
    ['Error code', entry.errorCode],
    ['Stage', entry.stage],
    ['Attempt number', entry.attemptNumber],
  ] as const
  return (
    <details className="api-review-card">
      <summary>
        <time dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleString()}</time>
        <strong>{services[entry.service]}</strong>
        {entry.level && <span>{levels[entry.level]}</span>}
        <span className="logs-message">{entry.message}</span>
      </summary>
      <dl>
        {details.map(
          ([label, value]) =>
            value !== undefined && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {entry.errorDetails != null && (
        <LogEvidence label="Error details" value={entry.errorDetails} />
      )}
      {entry.stackTrace && <LogEvidence label="Stack trace" value={entry.stackTrace} />}
      {entry.metadata && <LogEvidence label="Metadata" value={entry.metadata} />}
      <button
        className="button secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(JSON.stringify(entry, null, 2))
            toast.success('Copied log entry')
          } catch {
            toast.error('Clipboard access is unavailable')
          }
        }}
      >
        Copy log entry
      </button>
    </details>
  )
}

function LogEvidence({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="logs-evidence">
      <strong>{label}</strong>
      <pre>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre>
    </div>
  )
}

function exportLogs(items: DashboardLogEntry[]) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'dashboard-operational-logs.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
