import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Download,
  ExternalLink,
  FileText,
  Filter,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unplug,
  X,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { GlobalDateRange } from '@/types/dashboard'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ApiError } from '@/lib/api/client'
import { refreshIntervalMs } from '@/lib/config'
import {
  useDashboardCapabilitiesQuery,
  useDashboardCreditNoteDetailQuery,
  useDashboardCreditNoteListQuery,
  useDashboardDocumentDetailQuery,
  useDashboardDeviceDiagnosticsQuery,
  useDashboardInvoiceDetailQuery,
  useDashboardInvoiceListQuery,
  useDashboardManualReviewQuery,
  useDashboardOverviewQuery,
  useDashboardReconciliationQuery,
  useDashboardServiceHealthQuery,
  useDashboardWritebacksQuery,
} from './queries'
import type {
  DashboardCreditNoteState,
  DashboardCreditNoteWritebackStatus,
  DashboardInvoiceReconciliationStatus,
  DashboardInvoiceTransmissionStatus,
  DashboardInvoiceWritebackFilter,
  DashboardInvoiceStatus,
  DashboardCreditNoteItem,
  DashboardInvoiceItem,
  DashboardInvoiceDetail,
  DashboardCreditNoteDetail,
} from './schemas'
import { invoiceFiscalizationStatusSchema, creditNoteFiscalizationStateSchema } from './schemas'
import { ApiOperationsHome, ApiWritebackOperations } from './ApiOperations'
import { FailureDiagnostic } from './FailureDiagnostic'
import { fiscalizationStatusPresentation } from './fiscalization-status-presentation'
import { documentRoutePath } from './document-routes'
import { parsePreExecutionDiagnostics } from './pre-execution-diagnostics'
import { DocumentDetailView } from './DocumentDetailView'
import { ZohoBooksLink } from './ZohoBooksLink'
import { ManualReconciliation } from './ManualReconciliation'
import { WritebackRecovery } from './WritebackRecovery'
import { OverviewDateFilters, useOverviewDateRange } from './OverviewDateFilters'
import { documentDate } from './document-provisional'
import { receiptStateLabel } from './device-contracts'
import {
  overviewDateLabel,
  overviewMetrics,
  overviewRequestTone,
  recentOverviewPageSize,
  recentOverviewRequests,
} from './overview-metrics'
import { useReceiptState } from './useReceiptState'
import { documentLogsPath, operationalLogsId } from './log-navigation'
import './api-operational-pages.css'

type RecordKind = 'invoice' | 'credit_note'
type SelectedRecord = { kind: RecordKind; id: string }
const localMockApiEnabled = import.meta.env.DEV && import.meta.env.VITE_DATA_MODE === 'mock'

const rangeDuration: Record<GlobalDateRange, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
}

function dateRange(range: GlobalDateRange, anchor: number) {
  const end = new Date(anchor)
  const start = new Date(end.getTime() - rangeDuration[range])
  return { createdFrom: start.toISOString(), createdTo: end.toISOString() }
}

function useRollingDateRange(range: GlobalDateRange) {
  const [anchor, setAnchor] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setAnchor(Date.now())
    const interval = window.setInterval(update, refreshIntervalMs)
    window.addEventListener('dashboard:refresh-range', update)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('dashboard:refresh-range', update)
    }
  }, [])
  return useMemo(() => dateRange(range, anchor), [range, anchor])
}

function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function Heading({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="page-heading api-page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
      {localMockApiEnabled && (
        <div className="api-source-note api-demo-provenance" role="status">
          DEMO DATA. Local fictional fixtures only. This is not live or persisted middleware data.
        </div>
      )}
      {!localMockApiEnabled && (
        <div className="api-source-note" role="status">
          Data is read through the authenticated dashboard gateway. Features without a supported
          middleware resource are shown as unavailable.
        </div>
      )}
    </div>
  )
}

function Availability({
  title,
  description,
  kind = 'unavailable',
  action,
}: {
  title: string
  description: string
  kind?: 'unavailable' | 'error' | 'loading' | 'empty'
  action?: () => void
}) {
  const Icon =
    kind === 'loading'
      ? RefreshCw
      : kind === 'error'
        ? AlertCircle
        : kind === 'empty'
          ? Search
          : Unplug
  return (
    <div className={`api-availability ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={20} aria-hidden="true" />
      <strong>{title}</strong>
      <span>{description}</span>
      {action && (
        <button className="button secondary" type="button" onClick={action}>
          <RefreshCw size={13} /> Try again
        </button>
      )}
    </div>
  )
}

function DataState({
  isLoading,
  isError,
  hasData = false,
  error,
  refetch,
}: {
  isLoading: boolean
  isError: boolean
  hasData?: boolean
  error: unknown
  refetch: () => unknown
}) {
  if (isLoading)
    return (
      <Availability
        kind="loading"
        title={localMockApiEnabled ? 'Loading local demo fixtures' : 'Loading dashboard data'}
        description={
          localMockApiEnabled
            ? 'A local fixture response is being validated.'
            : 'The authenticated dashboard read request is in progress.'
        }
      />
    )
  if (isError && hasData)
    return (
      <div className="api-stale-alert" role="status">
        {localMockApiEnabled
          ? 'Fixture refresh failed. Showing the last validated local sample.'
          : 'Refresh failed. Showing the last successful dashboard API response. A manual refresh can retry this safe GET request.'}
      </div>
    )
  if (isError) {
    const message = error instanceof Error ? error.message : 'Dashboard data could not be loaded.'
    return (
      <Availability
        kind="error"
        title="Data unavailable"
        description={message}
        action={() => void refetch()}
      />
    )
  }
  return null
}

export function statusBadgeTone(
  value: string | null | undefined,
): 'good' | 'bad' | 'warn' | 'neutral' {
  const normalized = (value ?? 'unknown').toLowerCase()
  if (/unavailable|unreachable|not[_ -]?available|fail|reject|error|conflict/.test(normalized))
    return 'bad'
  if (
    /pending|progress|review|unknown|blocked|partial|not_configured|unverified|reconciliation_required|not[_ -]?(ready|confirmed|completed)|incomplete/.test(
      normalized,
    )
  )
    return 'warn'
  if (/succeed|complete|confirm|fiscalized|available|reachable|ready|accepted/.test(normalized))
    return 'good'
  return 'neutral'
}

function StatusBadge({
  value,
  tone = statusBadgeTone(value),
}: {
  value: string | null | undefined
  tone?: ReturnType<typeof statusBadgeTone>
}) {
  return <span className={`badge ${tone}`}>{(value ?? 'unknown').replaceAll('_', ' ')}</span>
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

function fiscalizationFailurePreview(row: DashboardInvoiceItem | DashboardCreditNoteItem) {
  const failed =
    row.fiscalizationStatus === 'Failed' ||
    row.fiscalizationStatus === 'OutcomeUnknown' ||
    row.fiscalizationStatus === 'FAILED' ||
    row.fiscalizationStatus === 'RECONCILIATION_REQUIRED' ||
    row.fiscalizationStatus === 'MANUAL_REVIEW_REQUIRED' ||
    row.fiscalizationStatus === 'BLOCKED_CAPABILITY'
  if (!failed) return null

  const recordedMessage = row.lastError?.message
  if (!recordedMessage) return 'Open document details for available failure evidence.'
  const isPreExecutionBlocked = row.lastError?.code?.toLowerCase() === 'pre_execution_blocked'
  if (isPreExecutionBlocked) {
    const parsed = parsePreExecutionDiagnostics(recordedMessage)
    const firstIssue = parsed.diagnostics[0]
    if (firstIssue) {
      const additionalCount = parsed.diagnostics.length - 1
      return `${firstIssue.fieldPath}: ${firstIssue.message}${additionalCount > 0 ? ` · ${additionalCount} more recorded issue${additionalCount === 1 ? '' : 's'} in details` : ''}`
    }
    if (parsed.blockerCodes[0]) return `Recorded blocker: ${parsed.blockerCodes[0]}`
    if (parsed.fallbackMessage) return parsed.fallbackMessage
  }
  return recordedMessage
}

function Panel({
  title,
  subtitle,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={`panel api-panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

function Metric({
  label,
  value,
  foot,
  links,
}: {
  label: string
  value: string | number
  foot: string
  links?: { to: string; label: string }[]
}) {
  return (
    <div className="stat-card api-stat" role="group" aria-label={label}>
      <div className="stat-top">
        <span>{label}</span>
      </div>
      <strong className="stat-value" data-quantity={typeof value === 'number' || undefined}>
        {value}
      </strong>
      <small>{foot}</small>
      {links && (
        <div className="api-metric-links">
          {links.map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function Freshness({ value }: { value: Date | null | undefined }) {
  return (
    <span className="api-freshness">
      {value ? `Updated ${value.toLocaleTimeString()}` : 'Awaiting first data refresh'}
    </span>
  )
}

function formatDuration(seconds: number) {
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', `${minutes}m`].filter(Boolean).join(' ')
}

export function ApiOverview({
  range,
  view = 'overview',
}: {
  range: GlobalDateRange
  view?: 'overview' | 'monitoring'
}) {
  const rollingRange = useRollingDateRange(range)
  const dateSelection = useOverviewDateRange(rollingRange)
  const queryRange = dateSelection.range
  const query = useDashboardOverviewQuery(queryRange, dateSelection.valid)
  const manualReview = useDashboardManualReviewQuery({ page: 1, pageSize: 1 })
  const recentInvoices = useDashboardInvoiceListQuery(
    { page: 1, pageSize: recentOverviewPageSize, ...queryRange },
    dateSelection.valid,
  )
  const recentCreditNotes = useDashboardCreditNoteListQuery(
    { page: 1, pageSize: recentOverviewPageSize, ...queryRange },
    dateSelection.valid,
  )
  const health = useDashboardServiceHealthQuery()
  const receipt = useReceiptState(false)
  const overview = dateSelection.valid ? query.data : undefined
  const available = overview?.availability === 'available' ? overview : null
  const metrics = available ? overviewMetrics(available) : null
  const receiptRateDetail =
    metrics?.receiptConfirmationRate != null
      ? `${metrics.receiptConfirmationRate}% confirmed · ${metrics.confirmedReceipts} of ${metrics.requestTotal} requests in this range`
      : metrics?.requestTotal === 0 && metrics.confirmedReceipts === 0
        ? 'No fiscalization requests in this range'
        : 'Receipt confirmation rate unavailable'
  const manualReviewMetric = (
    <Metric
      label={localMockApiEnabled ? 'DEMO · MANUAL REVIEW' : 'INVOICE MANUAL-REVIEW CASES'}
      value={manualReview.data?.total ?? (manualReview.isLoading ? 'Loading…' : 'Unavailable')}
      foot={`All-time persisted invoice cases${manualReview.isError && manualReview.data ? ' · Stale' : ''}`}
      links={[{ to: '/manual-review', label: 'Review cases' }]}
    />
  )
  const {
    rows: recentRequests,
    inconsistent,
    truncated,
  } = recentOverviewRequests([recentInvoices.data, recentCreditNotes.data], queryRange)
  const history = [
    { label: 'Invoice', query: recentInvoices },
    { label: 'Credit-note', query: recentCreditNotes },
  ]
  const chartData =
    available &&
    metrics &&
    metrics.confirmedInvoices !== null &&
    metrics.confirmedCreditNotes !== null
      ? [
          {
            name: 'Invoices',
            Confirmed: metrics.confirmedInvoices,
            Other: available.metrics.invoices.totalRequests - metrics.confirmedInvoices,
          },
          {
            name: 'Credit notes',
            Confirmed: metrics.confirmedCreditNotes,
            Other: available.metrics.creditNotes.totalRequests - metrics.confirmedCreditNotes,
          },
        ]
      : null
  const healthData = health.data
  const receiptState = receipt.data
  const receiptStatus = receipt.isLoading
    ? 'Checking'
    : receipt.isError || !receiptState
      ? 'Unavailable'
      : receiptStateLabel(receiptState)
  const processUptime = healthData?.middlewareApi.processUptimeSeconds ?? 0
  const uptimeLabel =
    processUptime < 60 ? `${Math.floor(processUptime)}s` : formatDuration(processUptime)
  const healthPanel = (
    <Panel
      title="Current service diagnostics"
      subtitle="A point-in-time read; it does not represent historical uptime"
    >
      <DataState
        isLoading={health.isLoading}
        isError={health.isError}
        hasData={Boolean(health.data)}
        error={health.error}
        refetch={health.refetch}
      />
      {healthData && (
        <div className="api-health-list">
          <HealthRow
            label="Middleware API"
            value={healthData.middlewareApi.status}
            detail={`Process uptime ${uptimeLabel} · checked ${documentDate(healthData.checkedAt, true)}`}
          />
          <HealthRow
            label="Gateway"
            value={healthData.gateway.status}
            detail={
              healthData.gateway.lastSuccessfulCommunicationAt
                ? `Last successful communication ${documentDate(healthData.gateway.lastSuccessfulCommunicationAt, true)}`
                : 'Last successful communication unavailable'
            }
          />
          <HealthRow label="Database" value={healthData.database.status} />
          <HealthRow label="ZFPLabServer endpoint" value={healthData.zfplabserverEndpoint.status} />
          <HealthRow
            label="G03 communication"
            value={healthData.g03Communication.status}
            detail="A version response is not proof of physical device health."
          />
          <HealthRow label="Zoho Books" value={healthData.zohoBooks.status} />
          <HealthRow label="eTIMS" value={healthData.etims.status} />
          <HealthRow label="Physical device" value={healthData.physicalDevice.status} />
        </div>
      )}
      <div className="api-health-list">
        <HealthRow
          label="G03 current receipt"
          value={receiptStatus}
          detail={
            receiptState
              ? `${receipt.isError ? 'Previous observation' : 'Checked'} ${documentDate(receiptState.checkedAt, true)}`
              : undefined
          }
        />
      </div>
      <p className="api-note">
        <Link to="/device">G03 device diagnostics</Link>
      </p>
    </Panel>
  )

  const recentPanel = (
    <Panel
      title={localMockApiEnabled ? 'Recent demo requests' : 'Recent requests'}
      subtitle="Up to six updates from the first 25 returned requests per type, filtered by request creation time."
      className="api-recent-activity"
    >
      {history.map(({ label, query: source }) => (
        <div key={label}>
          {source.isLoading && (
            <p className="api-note" role="status">
              Loading {label.toLowerCase()} history…
            </p>
          )}
          {source.isError && (
            <Availability
              kind={source.data ? 'unavailable' : 'error'}
              title={source.data ? `${label} history is stale` : `${label} history unavailable`}
              description={
                source.error instanceof Error ? source.error.message : 'The dashboard read failed.'
              }
              action={() => void source.refetch()}
            />
          )}
        </div>
      ))}
      {(inconsistent || truncated) && (
        <p className="api-note" role="status">
          {inconsistent
            ? 'Some history rows are missing, duplicated or outside the selected range. Showing validated rows only.'
            : 'Partial view. Additional requests exist beyond the loaded pages.'}
        </p>
      )}
      {recentRequests.length > 0 ? (
        <div className="api-recent-list" role="list">
          {recentRequests.map((item) => (
            <div
              className="api-recent-row"
              role="listitem"
              key={`${item.documentType}-${item.requestId}`}
            >
              <span className="api-recent-type">
                {item.documentType === 'invoice' ? 'Invoice' : 'Credit note'}
              </span>
              <span className="api-recent-document">
                {item.zohoDocumentId &&
                documentRoutePath(item.documentType, item.zohoDocumentId) ? (
                  <Link
                    className="document-number"
                    to={documentRoutePath(item.documentType, item.zohoDocumentId)!}
                    aria-label={`Open ${item.documentType === 'invoice' ? 'invoice' : 'credit note'} details for ${item.documentNumber ?? item.zohoDocumentId}`}
                  >
                    {item.documentNumber ?? item.requestId}
                  </Link>
                ) : (
                  <strong>{item.documentNumber ?? item.requestId}</strong>
                )}
                <small>{item.requestId}</small>
                {item.lastError && (
                  <small className="api-fiscalization-failure-preview">
                    {item.lastError.message ??
                      (item.lastError.code
                        ? `Recorded error code: ${item.lastError.code}`
                        : 'Failure details are unavailable in this response. Open the document for available diagnostics.')}
                  </small>
                )}
              </span>
              <StatusBadge
                value={item.fiscalizationStatus}
                tone={overviewRequestTone(item.fiscalizationStatus)}
              />
              <time dateTime={item.updatedAt}>{documentDate(item.updatedAt, true)}</time>
              <Link
                to={`/requests?kind=${item.documentType}&id=${encodeURIComponent(item.requestId)}`}
              >
                View details
              </Link>
            </div>
          ))}
        </div>
      ) : (
        !inconsistent &&
        history.every(({ query: source }) => source.isSuccess && !source.isFetching) && (
          <Availability
            kind="empty"
            title="No recent requests in this range"
            description="The selected time window has no invoice or credit-note request records."
          />
        )
      )}
    </Panel>
  )

  return (
    <>
      <Heading
        title={view === 'monitoring' ? 'Monitoring' : 'Overview'}
        description={
          localMockApiEnabled
            ? 'Illustrative local fixture aggregates and sample dependency diagnostics.'
            : 'Aggregated persisted fiscalization data and current dependency diagnostics.'
        }
        action={
          overview && (
            <span className="api-freshness">
              {query.isError ? 'Stale aggregate' : 'Aggregate generated'}{' '}
              {documentDate(overview.generatedAt, true)}
            </span>
          )
        }
      />
      <OverviewDateFilters error={dateSelection.error} />
      <DataState
        isLoading={dateSelection.valid && query.isLoading}
        isError={dateSelection.valid && query.isError}
        hasData={Boolean(overview)}
        error={query.error}
        refetch={query.refetch}
      />
      <DataState
        isLoading={manualReview.isLoading}
        isError={manualReview.isError}
        hasData={Boolean(manualReview.data)}
        error={manualReview.error}
        refetch={manualReview.refetch}
      />
      {overview?.availability === 'unavailable' && (
        <Availability title="Overview aggregation unavailable" description={overview.reason} />
      )}
      {!available && healthPanel}
      {!available && dateSelection.valid && recentPanel}
      {available && metrics && (
        <>
          <div className="api-source-note">
            <ShieldCheck size={15} />{' '}
            {localMockApiEnabled
              ? 'Counts are derived from fictional local invoice and credit-note fixtures. Receipt confirmation states are illustrative only. '
              : 'Counts are grouped from persisted invoice and credit-note requests. Receipt success uses confirmed evidence only. '}
            <span>
              {[available.range.createdFrom, available.range.createdTo]
                .map((date) => overviewDateLabel(date))
                .join(' to ')}
            </span>
          </div>
          <div className="stat-grid api-stat-grid api-overview-totals">
            <Metric
              label="FISCALIZATION REQUESTS"
              value={metrics.requestTotal ?? 'Unavailable'}
              foot={`${available.metrics.invoices.totalRequests} invoice · ${available.metrics.creditNotes.totalRequests} credit-note requests`}
              links={[{ to: '/requests', label: 'View requests' }]}
            />
            <Metric
              label="CONFIRMED RECEIPTS"
              value={metrics.confirmedReceipts ?? 'Unavailable'}
              foot={receiptRateDetail}
              links={[{ to: '/requests', label: 'View evidence' }]}
            />
            <Metric
              label="FAILED EXECUTIONS"
              value={metrics.failed ?? 'Unavailable'}
              foot="Middleware-confirmed failed states"
              links={[
                { to: '/requests?kind=invoice&status=Failed', label: 'Invoices' },
                { to: '/requests?kind=credit_note&status=FAILED', label: 'Credit notes' },
              ]}
            />
            <Metric
              label="UNCERTAIN OUTCOMES"
              value={metrics.uncertain ?? 'Unavailable'}
              foot="Invoice OutcomeUnknown and credit-note RECONCILIATION_REQUIRED"
              links={[
                { to: '/requests?kind=invoice&status=OutcomeUnknown', label: 'Invoices' },
                {
                  to: '/requests?kind=credit_note&status=RECONCILIATION_REQUIRED',
                  label: 'Credit notes',
                },
              ]}
            />
          </div>
          <div className="api-dashboard-grid api-overview-activity">
            {recentPanel}
            <Panel
              title="Confirmed receipts by document type"
              subtitle={
                localMockApiEnabled
                  ? 'Grouped from local fixture requests in the selected range'
                  : 'Grouped from persisted requests in the selected range'
              }
            >
              {!chartData && (
                <Availability
                  title="Receipt comparison unavailable"
                  description="The returned receipt counts exceed their request totals."
                />
              )}
              {chartData && (
                <div
                  className="api-chart"
                  role="group"
                  aria-label={chartData
                    .map(
                      ({ name, Confirmed, Other }) =>
                        `${name}, ${Confirmed} confirmed, ${Other} without confirmed receipt evidence`,
                    )
                    .join('. ')}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      barSize={24}
                      margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        stroke="var(--chart-tick)"
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={90}
                        stroke="var(--chart-tick)"
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'var(--surface-2)' }}
                        itemStyle={{ color: 'var(--text)' }}
                        contentStyle={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          color: 'var(--text)',
                        }}
                      />
                      <Bar
                        dataKey="Confirmed"
                        stackId="a"
                        fill="var(--chart-confirmed)"
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="Other"
                        stackId="a"
                        fill="var(--chart-other)"
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="api-chart-legend">
                <span>
                  <i className="is-confirmed" /> Confirmed receipt
                </span>
                <span>
                  <i /> Requests without confirmed receipt evidence
                </span>
              </div>
              <p className="api-note">
                Historical trends, transaction value, latency, uptime, queue depth, incident totals
                and writeback recovery counts are unavailable in the selected-range aggregate.
              </p>
            </Panel>
          </div>
          <div className="api-dashboard-grid">
            <Panel title="Processing breakdown" className="api-breakdown">
              <Metric
                label="FISCALIZED INVOICES"
                value={metrics.confirmedInvoices ?? 'Unavailable'}
                foot="Invoice requests with persisted confirmed receipt evidence"
                links={[{ to: '/requests?kind=invoice', label: 'Invoice receipt evidence' }]}
              />
              <Metric
                label="FISCALIZED CREDIT NOTES"
                value={metrics.confirmedCreditNotes ?? 'Unavailable'}
                foot="Credit-note requests with persisted confirmed receipt evidence"
                links={[
                  { to: '/requests?kind=credit_note', label: 'Credit-note receipt evidence' },
                ]}
              />
              <Metric
                label="COMPLETED EXECUTIONS"
                value={metrics.completed ?? 'Unavailable'}
                foot="Invoice Succeeded and credit-note COMPLETED request states"
                links={[
                  { to: '/requests?kind=invoice&status=Succeeded', label: 'Invoices' },
                  { to: '/requests?kind=credit_note&status=COMPLETED', label: 'Credit notes' },
                ]}
              />
              <Metric
                label={
                  localMockApiEnabled ? 'DEMO · PENDING / IN PROGRESS' : 'PENDING / IN PROGRESS'
                }
                value={metrics.pending ?? 'Unavailable'}
                foot="Invoice and credit-note requests with pending or progress states"
                links={[
                  { to: '/requests?status=Pending', label: 'Pending invoices' },
                  { to: '/requests?status=InProgress', label: 'Active invoices' },
                ]}
              />
              <Metric
                label="RECONCILIATION REQUIRED"
                value={`${metrics.reconciliationInvoices ?? 'Unavailable'} / ${metrics.reconciliationCreditNotes ?? 'Unavailable'}`}
                foot="Invoice reconciliation status / credit-note request state"
                links={[
                  {
                    to: '/requests?kind=invoice&reconciliationStatus=reconciliation_required',
                    label: 'Invoices',
                  },
                  {
                    to: '/requests?kind=credit_note&status=RECONCILIATION_REQUIRED',
                    label: 'Credit notes',
                  },
                ]}
              />
              <Metric
                label="INVOICE TRANSMISSION CONFIRMED"
                value={metrics.confirmedTransmission ?? 'Unavailable'}
                foot={
                  metrics.pendingTransmission === null
                    ? 'Transmission breakdown unavailable'
                    : `${metrics.pendingTransmission} pending, ${metrics.unknownTransmission} unknown. Credit-note aggregates unavailable`
                }
                links={[
                  {
                    to: '/requests?kind=invoice&transmissionStatus=TRANSMISSION_CONFIRMED',
                    label: 'View confirmed transmissions',
                  },
                ]}
              />
              <Metric
                label="WRITEBACK ISSUES"
                value={metrics.writebackIssues ?? 'Unavailable'}
                foot={
                  metrics.writebackIssues === null
                    ? 'Writeback breakdown unavailable'
                    : `${metrics.failedWritebacks} failed · ${metrics.unknownWritebacks} outcome unknown`
                }
                links={[{ to: '/writeback', label: 'View writeback operations' }]}
              />
              <Metric
                label={localMockApiEnabled ? 'DEMO · WRITEBACK SUCCESS' : 'WRITEBACK SUCCESS'}
                value={
                  metrics.writebackSuccessRate !== null
                    ? `${metrics.writebackSuccessRate}%`
                    : metrics.writebacksWithKnownResults === 0
                      ? 'No known outcomes'
                      : 'Unavailable'
                }
                foot={
                  metrics.writebacksWithKnownResults === null
                    ? 'Writeback breakdown unavailable'
                    : `${metrics.succeededWritebacks} succeeded / ${metrics.writebacksWithKnownResults} known outcomes · ${metrics.pendingWritebacks} pending or in progress`
                }
                links={[{ to: '/writeback', label: 'View writeback states' }]}
              />
            </Panel>
            {healthPanel}
          </div>
        </>
      )}
      <div className="stat-grid api-stat-grid api-registers">
        <Metric
          label="TOTAL ZOHO INVOICES"
          value="Unavailable"
          foot="Zoho register reads do not provide a reliable total"
          links={[{ to: '/invoices', label: 'Open invoice register' }]}
        />
        <Metric
          label="TOTAL ZOHO CREDIT NOTES"
          value="Unavailable"
          foot="Zoho register reads do not provide a reliable total"
          links={[{ to: '/credit-notes', label: 'Open credit-note register' }]}
        />
        {manualReviewMetric}
      </div>
      <nav className="api-source-note api-metric-links" aria-label="Related operations">
        <Link to="/operations">Persisted pending operations</Link>
        <Link to="/events">Derived operational events</Link>
        <Link to="/health">System health and telemetry</Link>
      </nav>
    </>
  )
}

function HealthRow({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="api-health-row">
      <span>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <StatusBadge value={value} />
    </div>
  )
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
    .join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
  toast.success('Current authorized page exported as CSV')
}

function recordCsv(items: Array<DashboardInvoiceItem | DashboardCreditNoteItem>) {
  const header = [
    'Document type',
    'Document number',
    'Zoho document ID',
    'Request ID',
    'Amount',
    'Currency',
    'Fiscalization status',
    'Transmission status',
    'CU receipt number',
    'Writeback status',
    'Reconciliation status',
    'Created at',
  ]
  return [
    header,
    ...items.map((row) => [
      row.documentType,
      row.documentNumber ?? '',
      row.zohoDocumentId,
      row.requestId,
      row.amount ?? '',
      row.currency ?? '',
      row.fiscalizationStatus,
      row.transmissionStatus ?? '',
      row.receiptNumber ?? '',
      row.writebackStatus,
      row.reconciliationStatus ?? '',
      row.createdAt,
    ]),
  ]
}

export function ApiFiscalization({ range }: { range: GlobalDateRange }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [kind, setKind] = useState<RecordKind>(() =>
    new URLSearchParams(location.search).get('kind') === 'credit_note' ? 'credit_note' : 'invoice',
  )
  const [search, setSearch] = useState(
    () => new URLSearchParams(location.search).get('search') ?? '',
  )
  const debouncedSearch = useDebounced(search.trim())
  const [status, setStatus] = useState<'' | DashboardInvoiceStatus | DashboardCreditNoteState>(
    () => {
      const params = new URLSearchParams(location.search)
      const schema =
        params.get('kind') === 'credit_note'
          ? creditNoteFiscalizationStateSchema
          : invoiceFiscalizationStatusSchema
      const parsed = schema.safeParse(params.get('status'))
      return parsed.success ? parsed.data : ''
    },
  )
  const [transmission, setTransmission] = useState<'' | DashboardInvoiceTransmissionStatus>('')
  const [reconciliation, setReconciliation] = useState<
    '' | DashboardInvoiceReconciliationStatus | 'NOT_REQUIRED' | 'MANUAL_REVIEW_REQUIRED'
  >('')
  const [writeback, setWriteback] = useState<
    '' | DashboardInvoiceWritebackFilter | DashboardCreditNoteWritebackStatus
  >('')
  const [sort, setSort] = useState<'updated_desc' | 'updated_asc' | 'document_asc' | 'amount_desc'>(
    'updated_desc',
  )
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [selected, setSelected] = useState<SelectedRecord | null>(null)
  const [visibleColumns, setVisibleColumns] = useState({
    document: true,
    zoho: true,
    amount: true,
    fiscalization: true,
    transmission: true,
    receipt: true,
    writeback: true,
    attempts: true,
    updated: true,
  })
  const windowRange = useRollingDateRange(range)
  useEffect(
    () => setPage(1),
    [kind, debouncedSearch, status, transmission, reconciliation, writeback, range, pageSize],
  )
  const invoices = useDashboardInvoiceListQuery(
    {
      page,
      pageSize,
      search: debouncedSearch || undefined,
      status: status ? (status as DashboardInvoiceStatus) : undefined,
      transmissionStatus: transmission || undefined,
      reconciliationStatus:
        reconciliation && !['NOT_REQUIRED', 'MANUAL_REVIEW_REQUIRED'].includes(reconciliation)
          ? (reconciliation as DashboardInvoiceReconciliationStatus)
          : undefined,
      writebackStatus: writeback ? (writeback as DashboardInvoiceWritebackFilter) : undefined,
      ...windowRange,
    },
    kind === 'invoice',
  )
  const creditNotes = useDashboardCreditNoteListQuery(
    {
      page,
      pageSize,
      search: debouncedSearch || undefined,
      state: status ? (status as DashboardCreditNoteState) : undefined,
      reconciliationState: reconciliation ? reconciliation.toUpperCase() : undefined,
      writebackState: writeback
        ? writeback === 'not_attempted'
          ? 'NOT_STARTED'
          : writeback.toUpperCase()
        : undefined,
      ...windowRange,
    },
    kind === 'credit_note',
  )
  const sourceRows = kind === 'invoice' ? invoices.data?.items : creditNotes.data?.items
  const rows = sourceRows?.slice().sort((a, b) => {
    if (sort === 'updated_asc') return Date.parse(a.updatedAt) - Date.parse(b.updatedAt)
    if (sort === 'document_asc')
      return (a.documentNumber ?? '').localeCompare(b.documentNumber ?? '')
    if (sort === 'amount_desc') return Number(b.amount ?? 0) - Number(a.amount ?? 0)
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  })
  const current = kind === 'invoice' ? invoices : creditNotes
  const total = kind === 'invoice' ? (invoices.data?.total ?? 0) : (creditNotes.data?.total ?? 0)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const reconciliationOptions =
    kind === 'invoice'
      ? [
          'not_configured',
          'blocked',
          'pending',
          'in_progress',
          'accepted',
          'rejected',
          'outcome_unknown',
          'reconciliation_required',
          'reconciling',
        ]
      : [
          'NOT_REQUIRED',
          'PENDING',
          'CONFIRMED',
          'RECONCILIATION_REQUIRED',
          'RECONCILING',
          'CONFLICT',
          'MANUAL_REVIEW_REQUIRED',
        ]
  const writebackOptions =
    kind === 'invoice'
      ? ['not_attempted', 'in_progress', 'succeeded', 'failed', 'outcome_unknown']
      : ['not_attempted', 'pending', 'in_progress', 'succeeded', 'failed', 'outcome_unknown']

  useEffect(() => {
    const state = location.state as { requestId?: string; documentType?: RecordKind } | null
    if (state?.requestId)
      setSelected({ id: state.requestId, kind: state.documentType ?? 'invoice' })
  }, [location.state])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const nextKind = params.get('kind') === 'credit_note' ? 'credit_note' : 'invoice'
    const parsedStatus = (
      nextKind === 'invoice' ? invoiceFiscalizationStatusSchema : creditNoteFiscalizationStateSchema
    ).safeParse(params.get('status'))
    setKind(nextKind)
    setStatus(parsedStatus.success ? parsedStatus.data : '')
    setSearch(params.get('search') ?? '')
    const id = params.get('id')
    if (id) setSelected({ id, kind: nextKind })
  }, [location.search])

  const exportRows = rows ?? []
  return (
    <>
      <Heading
        title="Fiscalization workspace"
        description={
          localMockApiEnabled
            ? 'Illustrative invoice and credit-note requests with sample evidence and processing history.'
            : 'Find invoice and credit-note requests, review failure reasons, and keep receipt, transmission, reconciliation, and writeback states distinct.'
        }
        action={<Freshness value={current.lastUpdatedAt} />}
      />
      <div className="api-source-note">
        <ShieldCheck size={15} />{' '}
        {localMockApiEnabled
          ? 'Local fictional fixtures only. Sample accepted or processing states are not live receipts.'
          : 'Persisted request coverage only: Zoho documents never submitted are unavailable. Accepted or processing states are never treated as confirmed receipts. Customer and Zoho-status filters require a full document API.'}
      </div>
      <Panel
        title="Fiscalization requests"
        subtitle={
          current.data
            ? `${total.toLocaleString()} matching ${kind === 'invoice' ? 'invoice' : 'credit-note'} records`
            : current.isLoading
              ? 'Loading record count…'
              : 'Record count unavailable'
        }
        className="api-table-panel"
      >
        <div className="api-toolbar">
          <div
            className="api-tabs"
            role="tablist"
            aria-label="Document type"
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
              const target =
                event.key === 'Home'
                  ? tabs[0]
                  : event.key === 'End'
                    ? tabs[1]
                    : tabs[kind === 'invoice' ? 1 : 0]
              target?.focus()
              if (target?.getAttribute('aria-selected') === 'false') target.click()
            }}
          >
            <button
              type="button"
              role="tab"
              id="tab-invoice"
              aria-controls="fiscalization-results"
              tabIndex={kind === 'invoice' ? 0 : -1}
              aria-selected={kind === 'invoice'}
              className={kind === 'invoice' ? 'selected' : ''}
              onClick={() => {
                setKind('invoice')
                setStatus('')
                setTransmission('')
                setReconciliation('')
                setWriteback('')
              }}
            >
              Invoices
            </button>
            <button
              type="button"
              role="tab"
              id="tab-credit_note"
              aria-controls="fiscalization-results"
              tabIndex={kind === 'credit_note' ? 0 : -1}
              aria-selected={kind === 'credit_note'}
              className={kind === 'credit_note' ? 'selected' : ''}
              onClick={() => {
                setKind('credit_note')
                setStatus('')
                setTransmission('')
                setReconciliation('')
                setWriteback('')
              }}
            >
              Credit notes
            </button>
          </div>
          <label className="api-search">
            <Search size={15} />
            <input
              aria-label="Search records"
              placeholder="Document number, Zoho ID or request ID"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="api-filter">
            <span>
              <Filter size={14} aria-hidden="true" /> Status
            </span>
            <select
              aria-label="Fiscalization status"
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              <option value="">All statuses</option>
              {(kind === 'invoice'
                ? ['Pending', 'InProgress', 'Succeeded', 'Failed', 'OutcomeUnknown']
                : [
                    'PENDING',
                    'IN_PROGRESS',
                    'FISCALIZED',
                    'COMPLETED',
                    'FAILED',
                    'MANUAL_REVIEW_REQUIRED',
                    'RECONCILIATION_REQUIRED',
                    'WRITEBACK_PENDING',
                  ]
              ).map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          {kind === 'invoice' && (
            <label className="api-filter">
              <span>Transmission</span>
              <select
                aria-label="Transmission status"
                value={transmission}
                onChange={(event) => setTransmission(event.target.value as typeof transmission)}
              >
                <option value="">All</option>
                <option value="TRANSMISSION_PENDING">Pending</option>
                <option value="TRANSMISSION_CONFIRMED">Confirmed</option>
              </select>
            </label>
          )}
          <label className="api-filter">
            <span>Reconciliation</span>
            <select
              aria-label="Reconciliation status"
              value={reconciliation}
              onChange={(event) => setReconciliation(event.target.value as typeof reconciliation)}
            >
              <option value="">All</option>
              {reconciliationOptions.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="api-filter">
            <span>Writeback</span>
            <select
              aria-label="Writeback status"
              value={writeback}
              onChange={(event) => setWriteback(event.target.value as typeof writeback)}
            >
              <option value="">All</option>
              {writebackOptions.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="api-filter">
            <span>Rows</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(event) => setPageSize(Number(event.target.value))}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
          <label className="api-filter">
            <span>Sort loaded page</span>
            <select
              aria-label="Sort current page"
              value={sort}
              onChange={(event) => setSort(event.target.value as typeof sort)}
            >
              <option value="updated_desc">Most recently updated</option>
              <option value="updated_asc">Least recently updated</option>
              <option value="document_asc">Document number</option>
              <option value="amount_desc">Amount (high to low)</option>
            </select>
          </label>
          <details className="api-column-menu">
            <summary>Columns</summary>
            <div role="group" aria-label="Visible fiscalization columns">
              {Object.entries({
                document: 'Document',
                zoho: 'Zoho ID / customer',
                amount: 'Amount',
                fiscalization: 'Fiscalization',
                transmission: 'Transmission',
                receipt: 'CU receipt',
                writeback: 'Zoho writeback',
                attempts: 'Attempts',
                updated: 'Updated',
              }).map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={visibleColumns[key as keyof typeof visibleColumns]}
                    onChange={(event) =>
                      setVisibleColumns((current) => ({ ...current, [key]: event.target.checked }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </details>
          <button
            className="button secondary api-export"
            onClick={() => downloadCsv('zohoarmco-fiscalization-page.csv', recordCsv(exportRows))}
            disabled={!exportRows.length}
          >
            <Download size={14} /> Export page
          </button>
        </div>
        <div role="tabpanel" id="fiscalization-results" aria-labelledby={`tab-${kind}`}>
          {kind === 'invoice' && transmission && (
            <p className="api-note" role="status">
              {localMockApiEnabled
                ? 'This demo filter matches sample invoice transmission fields.'
                : 'This filter matches the persisted invoice transmission status. Some legacy rows display a status derived from validated receipt evidence and may not match until the middleware exposes a normalized status filter.'}
            </p>
          )}
          {current.isLoading || (current.isError && !current.data) ? (
            <DataState
              isLoading={current.isLoading}
              isError={current.isError}
              error={current.error}
              refetch={current.refetch}
            />
          ) : (
            <>
              <DataState
                isLoading={false}
                isError={current.isError}
                hasData={Boolean(current.data)}
                error={current.error}
                refetch={current.refetch}
              />
              {rows?.length ? (
                <>
                  <div
                    className="table-wrap api-table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-label="Fiscalization history"
                  >
                    <table
                      className="data-table api-data-table"
                      aria-label="Fiscalization requests"
                    >
                      <thead>
                        <tr>
                          {visibleColumns.document && <th scope="col">Document</th>}
                          {visibleColumns.zoho && <th scope="col">Zoho ID / customer</th>}
                          {visibleColumns.amount && (
                            <th scope="col" className="amount">
                              Amount
                            </th>
                          )}
                          {visibleColumns.fiscalization && <th scope="col">Fiscalization</th>}
                          {visibleColumns.transmission && <th scope="col">Transmission</th>}
                          {visibleColumns.receipt && <th scope="col">CU receipt</th>}
                          {visibleColumns.writeback && (
                            <th scope="col" aria-label="ZOHO WRITEBACK">
                              Zoho writeback
                            </th>
                          )}
                          {visibleColumns.attempts && <th scope="col">Attempts</th>}
                          {visibleColumns.updated && <th scope="col">Updated</th>}
                          <th scope="col">Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr
                            key={row.requestId}
                            className="api-click-row"
                            onClick={() =>
                              navigate(
                                documentRoutePath(row.documentType, row.zohoDocumentId) ??
                                  '/fiscalization',
                              )
                            }
                            tabIndex={0}
                            onKeyDown={(event) =>
                              event.key === 'Enter' &&
                              navigate(
                                documentRoutePath(row.documentType, row.zohoDocumentId) ??
                                  '/fiscalization',
                              )
                            }
                          >
                            {visibleColumns.document && (
                              <td>
                                <div className="books-document-actions">
                                  <Link
                                    className="document-number"
                                    to={
                                      documentRoutePath(row.documentType, row.zohoDocumentId) ??
                                      '/fiscalization'
                                    }
                                    onClick={(event) => event.stopPropagation()}
                                    aria-label={`Open ${row.documentType === 'invoice' ? 'invoice' : 'credit note'} details for ${row.documentNumber ?? row.zohoDocumentId}`}
                                  >
                                    {row.documentNumber ?? 'Number unavailable'}
                                  </Link>
                                  <ZohoBooksLink
                                    kind={row.documentType}
                                    zohoDocumentId={row.zohoDocumentId}
                                  />
                                </div>
                                <small>
                                  {row.documentType.replace('_', ' ')} · {row.requestId}
                                </small>
                              </td>
                            )}
                            {visibleColumns.zoho && (
                              <td>
                                <strong>{row.zohoDocumentId}</strong>
                                <small>
                                  {row.customerName ??
                                    (row.documentType === 'credit_note'
                                      ? 'Customer not persisted'
                                      : 'Customer unavailable')}
                                  {row.documentType === 'credit_note' &&
                                  row.originalInvoice.invoiceNumber
                                    ? ` · against ${row.originalInvoice.invoiceNumber}`
                                    : ''}
                                </small>
                              </td>
                            )}
                            {visibleColumns.amount && (
                              <td className="amount">{formatAmount(row.amount, row.currency)}</td>
                            )}
                            {visibleColumns.fiscalization && (
                              <td>
                                <StatusBadge value={row.fiscalizationStatus} />
                                <small>
                                  {row.confirmedReceiptEvidence
                                    ? 'Receipt evidence persisted'
                                    : 'No confirmed receipt evidence'}
                                </small>
                                {fiscalizationFailurePreview(row) && (
                                  <small className="api-fiscalization-failure-preview">
                                    {fiscalizationFailurePreview(row)}
                                  </small>
                                )}
                              </td>
                            )}
                            {visibleColumns.transmission && (
                              <td>
                                <StatusBadge value={transmissionDisplayValue(row)} />
                              </td>
                            )}
                            {visibleColumns.receipt && (
                              <td>
                                {row.receiptNumber ?? (
                                  <span className="api-muted">Not confirmed</span>
                                )}
                              </td>
                            )}
                            {visibleColumns.writeback && (
                              <td>
                                <StatusBadge value={row.writebackStatus} />
                              </td>
                            )}
                            {visibleColumns.attempts && <td>{row.attemptCount}</td>}
                            {visibleColumns.updated && (
                              <td>{new Date(row.updatedAt).toLocaleString()}</td>
                            )}
                            <td>
                              <div className="fiscalization-row-actions">
                                <Link
                                  to={`/requests?kind=${row.documentType}&id=${encodeURIComponent(row.requestId)}`}
                                  onClick={(event) => event.stopPropagation()}
                                  aria-label={`Open execution request ${row.requestId}`}
                                >
                                  Execution
                                </Link>
                                {!visibleColumns.document && (
                                  <ZohoBooksLink
                                    kind={row.documentType}
                                    zohoDocumentId={row.zohoDocumentId}
                                  />
                                )}
                                <button
                                  className="icon-button"
                                  aria-label={`Open execution details for ${row.documentNumber ?? row.requestId}`}
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    setSelected({ kind, id: row.requestId })
                                  }}
                                >
                                  <ExternalLink size={14} />
                                </button>
                                <Link
                                  className="icon-button"
                                  title="View logs"
                                  aria-label={`View logs for ${row.documentNumber ?? row.requestId}`}
                                  onClick={(event) => event.stopPropagation()}
                                  onKeyDown={(event) => event.stopPropagation()}
                                  to={documentLogsPath({
                                    requestId: row.requestId,
                                    zohoDocumentId: row.zohoDocumentId,
                                    documentType: row.documentType,
                                    documentNumber: row.documentNumber,
                                    correlationId:
                                      'correlationId' in row ? row.correlationId : undefined,
                                  })}
                                >
                                  <FileText size={14} />
                                </Link>
                                <ManualReconciliation request={row} linkWriteback />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={page}
                    pages={pages}
                    pageSize={pageSize}
                    total={total}
                    onPage={setPage}
                  />
                </>
              ) : (
                <Availability
                  kind="empty"
                  title="No matching requests"
                  description={
                    localMockApiEnabled
                      ? 'No local demo fixtures match the selected date range and filters.'
                      : 'No persisted records match the selected date range and filters.'
                  }
                />
              )}
            </>
          )}
        </div>
      </Panel>
      <AnimatePresence>
        {selected && <RecordDrawer selected={selected} onClose={() => setSelected(null)} />}
      </AnimatePresence>
    </>
  )
}

function formatAmount(amount: string | null, currency: string | null) {
  if (!amount) return '—'
  return `${currency ?? ''} ${amount}`.trim()
}

function Pagination({
  page,
  pages,
  pageSize,
  total,
  onPage,
}: {
  page: number
  pages: number
  pageSize: number
  total: number
  onPage: (page: number) => void
}) {
  return (
    <div className="api-pagination">
      <span>
        Showing {total ? ((page - 1) * pageSize + 1).toLocaleString() : 0} to{' '}
        {Math.min(page * pageSize, total).toLocaleString()} of {total.toLocaleString()}
      </span>
      <div>
        <button
          className="icon-button"
          aria-label="Previous page"
          onClick={() => onPage(Math.max(1, page - 1))}
          disabled={page <= 1}
        >
          <ChevronLeft size={16} />
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button
          className="icon-button"
          aria-label="Next page"
          onClick={() => onPage(Math.min(pages, page + 1))}
          disabled={page >= pages}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}

function ManualReviewPagination({
  page,
  hasMore,
  itemCount,
  onPage,
}: {
  page: number
  hasMore: boolean
  itemCount: number
  onPage: (page: number) => void
}) {
  return (
    <div className="api-pagination">
      <span>
        Page {page}, {itemCount} cases shown. Total unavailable
      </span>
      <div>
        <button
          className="icon-button"
          aria-label="Previous manual-review page"
          onClick={() => onPage(Math.max(1, page - 1))}
          disabled={page <= 1}
        >
          <ChevronLeft size={16} />
        </button>
        <span>Page {page}</span>
        <button
          className="icon-button"
          aria-label="Next manual-review page"
          onClick={() => onPage(page + 1)}
          disabled={!hasMore}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}

function copy(value: string) {
  void navigator.clipboard
    .writeText(value)
    .then(() => toast.success('Copied to clipboard'))
    .catch(() => toast.error('Clipboard access is unavailable'))
}

type CreditNoteDeviceOutcome = NonNullable<DashboardCreditNoteDetail['request']['deviceOutcome']>
type CreditNoteDeviceEvidence = NonNullable<
  NonNullable<DashboardCreditNoteDetail['request']['attempts'][number]['deviceEvidence']>[number]
>

const deviceOutcomeLabels: Record<keyof CreditNoteDeviceOutcome, string> = {
  open: 'Receipt opening outcome',
  failingStage: 'Recorded failing stage',
  failedCommandTransmitted: 'Failed command transmission',
  closeAttempted: 'Receipt close attempted',
  closeCommandTransmitted: 'Receipt close transmission',
  receiptOutcome: 'Recorded receipt outcome',
}

const commandArgumentLabels: Record<
  keyof NonNullable<CreditNoteDeviceEvidence['arguments']>,
  string
> = {
  NamePLU: 'NamePLU (product name)',
  name: 'name',
  itemName: 'itemName',
  SKU: 'SKU',
  sku: 'sku',
  ProductCode: 'ProductCode',
  productCode: 'productCode',
  lineNumber: 'lineNumber',
  LineNumber: 'LineNumber',
  Price: 'Serialized command price',
  price: 'price',
  MeasureUnit: 'Measurement unit',
  measureUnit: 'measureUnit',
  unit: 'unit',
  OptionVATClass: 'VAT class',
  vatClass: 'vatClass',
  VATGrRate: 'VAT rate',
  vatRate: 'vatRate',
  Quantity: 'Quantity',
  quantity: 'quantity',
  DiscAddP: 'DiscAddP',
  Discount: 'Discount',
  discount: 'discount',
  DiscountAmount: 'Discount amount',
  discountAmount: 'discountAmount',
}

const commandScalarLabels: Record<
  Exclude<keyof CreditNoteDeviceEvidence, 'arguments' | 'error'>,
  string
> = {
  command: 'Legacy command',
  status: 'Legacy status',
  stage: 'Processing stage',
  errorCategory: 'Error category',
  commandName: 'Command name',
  outcome: 'Recorded command outcome',
  httpStatus: 'HTTP status',
  resultCode: 'Device result code',
  errorCode: 'Error code',
  errorMessage: 'Recorded error message',
  errorDetails: 'Recorded error details',
  finalCommandOutcome: 'Final command outcome',
  startedAt: 'Command started at',
  responseObservedAt: 'Response observed at',
  attemptNumber: 'Attempt number',
  commandSequence: 'Command sequence',
  productLineNumber: 'Product line number',
  lineNumber: 'Line number',
}

const safeDiagnosticCopyFields = [
  'command',
  'status',
  'stage',
  'errorCategory',
  'commandName',
  'outcome',
  'httpStatus',
  'resultCode',
  'errorCode',
  'errorMessage',
  'errorDetails',
  'finalCommandOutcome',
  'startedAt',
  'responseObservedAt',
  'attemptNumber',
  'commandSequence',
  'productLineNumber',
  'lineNumber',
  'arguments',
  'error',
] as const

function diagnosticScalar(value: unknown): string | undefined {
  if (value === null) return 'null (recorded)'
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return undefined
}

function commandArgumentProductName(event: CreditNoteDeviceEvidence): string | undefined {
  const args = event.arguments
  if (!args) return undefined
  for (const key of [
    'NamePLU',
    'name',
    'itemName',
    'ProductCode',
    'productCode',
    'SKU',
    'sku',
  ] as const) {
    const value = diagnosticScalar(args[key])
    if (value !== undefined && value !== 'null (recorded)') return value
  }
  return undefined
}

function safeDiagnosticBundle(
  request: DashboardInvoiceDetail['request'] | DashboardCreditNoteDetail['request'],
) {
  return JSON.stringify(
    {
      requestId: request.requestId,
      documentType: request.documentType,
      fiscalizationStatus: request.fiscalizationStatus,
      failureDiagnostic: request.failureDiagnostic ?? null,
      lastError: request.lastError,
      ...('deviceOutcome' in request && request.deviceOutcome
        ? { deviceOutcome: request.deviceOutcome }
        : {}),
      attempts: request.attempts.map((attempt) => ({
        attemptNumber: attempt.attemptNumber,
        ...('outcome' in attempt
          ? {
              outcome: attempt.outcome,
              stage: attempt.stage,
              errorCode: attempt.errorCode,
              errorMessage: attempt.errorMessage,
            }
          : {
              status: attempt.status,
              stage: attempt.stage,
              errorCategory: attempt.errorCategory,
              errorDetails: attempt.errorDetails,
            }),
        failureDiagnostic: attempt.failureDiagnostic ?? null,
        ...('deviceEvidence' in attempt && attempt.deviceEvidence
          ? {
              deviceEvidence: attempt.deviceEvidence.map((event) =>
                Object.fromEntries(
                  safeDiagnosticCopyFields.flatMap((key) =>
                    key in event ? [[key, event[key]]] : [],
                  ),
                ),
              ),
            }
          : {}),
      })),
    },
    null,
    2,
  )
}

export function RequestStatusExplanation({
  request,
}: {
  request: DashboardInvoiceDetail['request'] | DashboardCreditNoteDetail['request']
}) {
  const errorCode = request.lastError?.code ?? null
  const receiptConfirmed = request.confirmedReceiptEvidence && request.evidence !== null
  const diagnosticOutcomeUnknown =
    request.failureDiagnostic?.fiscalOutcome === 'uncertain' ||
    request.failureDiagnostic?.fiscalOutcome === 'unknown'
  const presentation = fiscalizationStatusPresentation({
    status:
      diagnosticOutcomeUnknown &&
      !['succeeded', 'completed', 'fiscalized', 'reconciliation_required'].includes(
        request.fiscalizationStatus.toLowerCase(),
      )
        ? 'OutcomeUnknown'
        : request.fiscalizationStatus,
    attemptCount: request.attemptCount,
    hasAttemptHistory: request.attempts.length > 0,
    errorCode,
    hasFailureEvidence: Boolean(
      request.lastError?.message ||
      request.failureDiagnostic?.observedFailure ||
      request.failureDiagnostic?.summary ||
      request.failureDiagnostic?.explanation ||
      request.attempts.some((attempt) => {
        const outcome = 'outcome' in attempt ? attempt.outcome : attempt.status
        return outcome === 'failed' || outcome === 'outcome_unknown'
      }),
    ),
    receiptConfirmed,
    transmissionStatus: request.transmissionStatus,
    reconciliationStatus: request.reconciliationStatus,
    writebackStatus: request.writebackStatus,
  })
  const failed = presentation.classification === 'failed'
  const blocked = presentation.classification === 'blocked'
  const outcomeUnknown = presentation.classification === 'outcome_unknown'
  const reconciliationRequired = presentation.classification === 'reconciliation_required'
  const attemptFailureReasons =
    failed || blocked || outcomeUnknown || reconciliationRequired
      ? request.attempts.flatMap((attempt) => {
          const attemptState = (
            'outcome' in attempt ? attempt.outcome : attempt.status
          )?.toLowerCase()
          if (attemptState !== 'failed' && attemptState !== 'outcome_unknown') return []
          const diagnostic = attempt.failureDiagnostic
          const recordedMessage =
            'errorMessage' in attempt ? attempt.errorMessage : attempt.errorDetails
          const deviceReasons =
            'deviceEvidence' in attempt
              ? (attempt.deviceEvidence ?? []).flatMap((event) => {
                  const nestedErrorMessage =
                    typeof event.error === 'string' ? event.error : event.error?.message
                  const eventMessage =
                    event.errorMessage ?? event.errorDetails ?? diagnosticScalar(nestedErrorMessage)
                  const hasFailure = Boolean(
                    event.outcome === 'command_error' ||
                    event.status?.toLowerCase() === 'failed' ||
                    event.errorCategory ||
                    event.errorCode ||
                    eventMessage,
                  )
                  if (!hasFailure) return []
                  const args = event.arguments
                  const lineNumber = [
                    event.productLineNumber,
                    event.lineNumber,
                    args?.lineNumber,
                    args?.LineNumber,
                  ]
                    .map(diagnosticScalar)
                    .find((value) => value !== undefined && value !== 'null (recorded)')
                  const product = commandArgumentProductName(event)
                  const resultCode = event.resultCode ?? event.errorCode
                  const details = [
                    `Attempt ${attempt.attemptNumber}`,
                    diagnosticScalar(event.stage),
                    lineNumber === undefined ? undefined : `line ${lineNumber}`,
                    product === undefined ? undefined : `product ${product}`,
                    resultCode === undefined
                      ? undefined
                      : `recorded device code ${diagnosticScalar(resultCode)}`,
                    eventMessage,
                  ].filter((value): value is string => Boolean(value))
                  return [details.join(' · ')]
                })
              : []
          return [
            diagnostic ? `Attempt ${attempt.attemptNumber}: ${diagnostic.category}` : undefined,
            diagnostic?.observedFailure,
            diagnostic?.summary,
            diagnostic?.explanation,
            diagnostic?.guidance,
            recordedMessage,
            ...deviceReasons,
          ].filter((value): value is string => Boolean(value))
        })
      : []
  const failureReasons =
    failed || blocked || outcomeUnknown || reconciliationRequired
      ? [
          request.failureDiagnostic?.observedFailure,
          request.lastError?.message,
          ...attemptFailureReasons,
        ].filter((value): value is string => Boolean(value))
      : []
  const statusOnlyMessage = presentation.message

  return (
    <FailureDiagnostic
      prominent
      diagnostic={request.failureDiagnostic}
      errorCode={errorCode}
      recordedMessage={request.lastError?.message}
      failureState={presentation.failureState}
      failureReasons={failureReasons}
      statusOnlyMessage={statusOnlyMessage}
    />
  )
}

function DeviceCommandEvidence({
  event,
  index,
}: {
  event: CreditNoteDeviceEvidence
  index: number
}) {
  const productName = commandArgumentProductName(event)
  const recordedError = diagnosticScalar(
    event.errorMessage ??
      event.errorDetails ??
      (typeof event.error === 'string' ? event.error : event.error?.message),
  )
  const stageLabel =
    event.stage === 'CREDIT_NOTE_OPEN'
      ? 'Receipt opening'
      : event.stage === 'CREDIT_NOTE_LINE'
        ? 'Credit-note line registration'
        : event.stage
          ? 'Recorded device step'
          : 'Device command'
  const outcome =
    event.outcome === 'command_error'
      ? 'The device returned a command error.'
      : event.outcome === 'response_received' && event.resultCode === 0
        ? 'The command succeeded (recorded device result code 0).'
        : event.outcome === 'response_received'
          ? 'A response was received.'
          : event.outcome
            ? `Recorded outcome: ${event.outcome}`
            : event.status
              ? `Legacy status: ${event.status}`
              : 'Outcome not reported'

  return (
    <article className="api-attempt-card" aria-label={`Command evidence event ${index + 1}`}>
      <strong>
        {index + 1}. {stageLabel}
      </strong>
      <DetailLine label="Recorded command outcome" value={outcome} />
      {productName && <DetailLine label="Affected product or item" value={productName} />}
      {recordedError && <DetailLine label="Recorded command error" value={recordedError} />}
      <details>
        <summary>Technical command details</summary>
        {Object.entries(commandScalarLabels).map(([key, label]) => {
          const value = diagnosticScalar(event[key as keyof CreditNoteDeviceEvidence])
          return value === undefined ? null : <DetailLine key={key} label={label} value={value} />
        })}
        {event.arguments && (
          <section aria-label="Allowlisted command arguments">
            <h5>Recorded command arguments</h5>
            {Object.entries(commandArgumentLabels).map(([key, label]) => {
              const value = diagnosticScalar(
                event.arguments?.[key as keyof NonNullable<CreditNoteDeviceEvidence['arguments']>],
              )
              return value === undefined ? null : (
                <DetailLine key={key} label={label} value={value} />
              )
            })}
          </section>
        )}
        {event.error && typeof event.error === 'object' && (
          <section aria-label="Allowlisted device error evidence">
            <h5>Recorded device error fields</h5>
            {Object.entries(event.error).map(([key, value]) => {
              const display = diagnosticScalar(value)
              return display === undefined ? null : (
                <DetailLine key={key} label={`Device error ${key}`} value={display} />
              )
            })}
          </section>
        )}
      </details>
    </article>
  )
}

export function RecordDrawer({
  selected,
  onClose,
}: {
  selected: SelectedRecord
  onClose: () => void
}) {
  const invoice = useDashboardInvoiceDetailQuery(selected.kind === 'invoice' ? selected.id : '')
  const credit = useDashboardCreditNoteDetailQuery(
    selected.kind === 'credit_note' ? selected.id : '',
  )
  const query = selected.kind === 'invoice' ? invoice : credit
  const request = query.data?.request
  const documentLabel = selected.kind === 'invoice' ? 'invoice' : 'credit note'
  const sourceDocument = useDashboardDocumentDetailQuery(
    selected.kind,
    request?.zohoDocumentId ?? '',
    Boolean(request?.zohoDocumentId),
  )
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeWithKeyboard = useEffectEvent(onClose)
  useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      )
    focusable()[0]?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeWithKeyboard()
      }
      if (event.key === 'Tab') {
        const elements = focusable()
        if (elements.length === 0) return
        if (event.shiftKey && document.activeElement === elements[0]) {
          event.preventDefault()
          elements.at(-1)?.focus()
        } else if (!event.shiftKey && document.activeElement === elements.at(-1)) {
          event.preventDefault()
          elements[0]?.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [selected.kind, selected.id])
  return (
    <motion.div
      className="drawer-backdrop"
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <motion.div
        ref={dialogRef}
        className="detail-drawer api-detail-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-record-title"
        initial={{ x: 40 }}
        animate={{ x: 0 }}
        exit={{ x: 40 }}
        transition={{ duration: 0.18 }}
      >
        <div className="drawer-head">
          <div>
            <h2 id="api-record-title">{request?.documentNumber ?? selected.id}</h2>
            <p>{localMockApiEnabled ? 'Demo request detail' : 'Persisted request detail'}</p>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close details"
          >
            <X size={17} />
          </button>
        </div>
        {request && !query.isError && !query.isLoading && (
          <RequestStatusExplanation request={request} />
        )}
        <div className="drawer-scroll">
          {request && (
            <nav className="api-drawer-links" aria-label="Request references">
              <Link
                to={documentRoutePath(selected.kind, request.zohoDocumentId) ?? '/fiscalization'}
              >
                {selected.kind === 'invoice' ? 'Invoice Details' : 'Credit Note Details'}
              </Link>
              <Link
                to={documentLogsPath({
                  requestId: request.requestId,
                  zohoDocumentId: request.zohoDocumentId,
                  documentType: request.documentType,
                  documentNumber: request.documentNumber,
                  correlationId:
                    'correlationId' in request && typeof request.correlationId === 'string'
                      ? request.correlationId
                      : undefined,
                })}
              >
                View logs
              </Link>{' '}
              <ZohoBooksLink kind={selected.kind} zohoDocumentId={request.zohoDocumentId} />
            </nav>
          )}
          {query.error instanceof ApiError && query.error.kind === 'disabled' ? (
            <Availability
              title="Request detail currently unavailable"
              description={query.error.message}
            />
          ) : (
            <DataState
              isLoading={query.isLoading}
              isError={query.isError}
              hasData={Boolean(query.data)}
              error={query.error}
              refetch={query.refetch}
            />
          )}
          {!query.isError && !query.isLoading && request && (
            <>
              <div className="api-detail-summary">
                <StatusBadge value={request.fiscalizationStatus} />
                <StatusBadge value={request.writebackStatus} />
                <div>
                  <span>Request ID</span>
                  <button
                    type="button"
                    aria-label={`Copy request ID ${request.requestId}`}
                    onClick={() => copy(request.requestId)}
                  >
                    <code>{request.requestId}</code>
                    <Clipboard size={13} />
                  </button>
                </div>
                <div>
                  <span>Zoho document</span>
                  <button
                    type="button"
                    aria-label={`Copy Zoho document ID ${request.zohoDocumentId}`}
                    onClick={() => copy(request.zohoDocumentId)}
                  >
                    <code>{request.zohoDocumentId}</code>
                    <Clipboard size={13} />
                  </button>
                </div>
              </div>
              <ProcessingDiagnostics request={request} />
              <ManualReconciliation request={request} />
              <DetailSection title="Document & processing">
                <DetailLine label="Type" value={selected.kind.replace('_', ' ')} />
                <DetailLine label="Amount" value={formatAmount(request.amount, request.currency)} />
                <DetailLine label="Created" value={new Date(request.createdAt).toLocaleString()} />
                <DetailLine label="Updated" value={new Date(request.updatedAt).toLocaleString()} />
                <DetailLine
                  label="Fiscalized at"
                  value={
                    request.fiscalizedAt
                      ? new Date(request.fiscalizedAt).toLocaleString()
                      : 'Not confirmed'
                  }
                />
                <DetailLine
                  label="Reconciliation"
                  value={request.reconciliationStatus ?? 'Unavailable'}
                />
                <DetailLine
                  label="Transmission"
                  value={transmissionDisplayValue(request) ?? 'Unavailable'}
                />
              </DetailSection>
              <DetailSection title={`Zoho Books source ${documentLabel}`}>
                {sourceDocument.isLoading ? (
                  <p role="status">Loading source {documentLabel} details from Zoho Books…</p>
                ) : sourceDocument.isError ? (
                  <p role="alert">
                    Source {documentLabel} details unavailable:{' '}
                    {sourceDocument.error instanceof Error
                      ? sourceDocument.error.message
                      : 'The source document could not be retrieved.'}
                  </p>
                ) : sourceDocument.data ? (
                  <DocumentDetailView
                    data={sourceDocument.data}
                    kind={selected.kind}
                    showBooksLink={false}
                  />
                ) : (
                  <p role="status">Source {documentLabel} details are not available.</p>
                )}
              </DetailSection>
              {selected.kind === 'invoice' ? (
                <InvoiceDetail request={request as NonNullable<typeof invoice.data>['request']} />
              ) : (
                <CreditNoteDetail request={request as NonNullable<typeof credit.data>['request']} />
              )}
              <DetailSection title="Validation evidence">
                <span className="api-muted">
                  The middleware contract does not expose a separate persisted validation-result
                  collection.
                </span>
              </DetailSection>
              <DetailSection title="Attempt history">
                {request.attempts.length ? (
                  request.attempts.map((attempt) => (
                    <article className="api-attempt-card" key={attempt.attemptNumber}>
                      <div className="api-review-top">
                        <strong>
                          Attempt {attempt.attemptNumber}
                          {'stage' in attempt && attempt.stage ? ` · ${attempt.stage}` : ''}
                        </strong>
                        <StatusBadge
                          value={'outcome' in attempt ? attempt.outcome : attempt.status}
                        />
                      </div>
                      <DetailLine
                        label="Started"
                        value={new Date(attempt.startedAt).toLocaleString()}
                      />
                      <DetailLine
                        label="Completed"
                        value={
                          attempt.completedAt
                            ? new Date(attempt.completedAt).toLocaleString()
                            : 'Not completed'
                        }
                      />
                      <FailureDiagnostic
                        diagnostic={attempt.failureDiagnostic}
                        attemptNumber={attempt.attemptNumber}
                      />
                      {'errorCode' in attempt ? (
                        <>
                          <DetailLine
                            label="Technical error detail"
                            value={attempt.errorMessage ?? 'Not reported.'}
                          />
                          {attempt.receiptNumber && (
                            <DetailLine
                              label="Attempt receipt"
                              value={attempt.receiptNumber}
                              copyValue={attempt.receiptNumber}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <DetailLine
                            label="Technical error detail"
                            value={attempt.errorDetails ?? 'Not reported.'}
                          />
                          {attempt.deviceEvidence?.length ? (
                            <section
                              aria-label={`Attempt ${attempt.attemptNumber} command history`}
                            >
                              <h4>Ordered device command evidence</h4>
                              {attempt.deviceEvidence.map((evidence, index) => (
                                <DeviceCommandEvidence
                                  key={`${attempt.attemptNumber}-${index}`}
                                  event={evidence}
                                  index={index}
                                />
                              ))}
                            </section>
                          ) : (
                            <p className="api-muted">
                              No per-command device evidence was returned.
                            </p>
                          )}
                        </>
                      )}
                    </article>
                  ))
                ) : (
                  <span className="api-muted">No persisted attempts.</span>
                )}
              </DetailSection>
              {request.lastError && (
                <div className="api-error-evidence">
                  <AlertCircle size={15} />
                  <div>
                    <strong>Recorded error</strong>
                    <p>{request.lastError.message ?? 'No safe error message was returned.'}</p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

function ProcessingDiagnostics({
  request,
}: {
  request: DashboardInvoiceDetail['request'] | DashboardCreditNoteDetail['request']
}) {
  // Keep historical errors in attempt history when the current execution succeeded.
  const succeeded =
    request.fiscalizationStatus === 'Succeeded' ||
    request.fiscalizationStatus === 'COMPLETED' ||
    request.fiscalizationStatus === 'FISCALIZED'
  const failedAttempt = succeeded
    ? undefined
    : [...request.attempts]
        .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt))
        .find((attempt) =>
          'outcome' in attempt
            ? attempt.outcome === 'failed' || attempt.outcome === 'outcome_unknown'
            : attempt.status === 'FAILED' || attempt.status === 'OUTCOME_UNKNOWN',
        )
  const outcome = failedAttempt
    ? 'outcome' in failedAttempt
      ? failedAttempt.outcome
      : failedAttempt.status
    : null
  const errorCategory = failedAttempt
    ? 'errorCategory' in failedAttempt
      ? failedAttempt.errorCategory
      : failedAttempt.errorCode
    : request.lastError?.code
  const confirmedReceipt = request.confirmedReceiptEvidence && request.evidence !== null
  const recordedReceiptOutcome =
    'deviceOutcome' in request ? request.deviceOutcome?.receiptOutcome : undefined
  const uncertainMutationResponseCode = request.lastError?.message?.match(
    /^ZFPLabServer may have processed the fiscal mutation; response outcome is uncertain \(ZFPLabServer rejection ([0-9]{1,4})\)\.$/,
  )?.[1]
  const receiptOutcomeSummary = confirmedReceipt
    ? 'Confirmed fiscal receipt evidence persisted'
    : recordedReceiptOutcome === undefined
      ? 'No confirmed fiscal receipt evidence; device outcome is not established here'
      : `Recorded outcome: ${diagnosticScalar(recordedReceiptOutcome)}; no confirmed receipt evidence`

  return (
    <section className="api-detail-section" aria-label="Processing diagnostics">
      <h3>Processing diagnostics</h3>
      <button
        className="button secondary"
        type="button"
        onClick={() => copy(safeDiagnosticBundle(request))}
      >
        <Clipboard size={14} aria-hidden="true" /> Copy diagnostic evidence
      </button>
      <DetailLine
        label="Affected document"
        value={request.documentNumber ?? request.zohoDocumentId}
      />
      <DetailLine label="Fiscalization request" value={request.requestId} />
      <DetailLine label="Recorded processing state" value={request.fiscalizationStatus} />
      {failedAttempt && <h4>Latest recorded attempt error</h4>}
      <DetailLine
        label="Latest error attempt number"
        value={failedAttempt ? String(failedAttempt.attemptNumber) : 'Not reported'}
      />
      <DetailLine
        label="Latest error attempt timestamp"
        value={
          failedAttempt
            ? new Date(failedAttempt.completedAt ?? failedAttempt.startedAt).toLocaleString()
            : 'Not reported'
        }
      />
      <DetailLine
        label="Latest stage with recorded error"
        value={failedAttempt?.stage ?? 'Not reported'}
      />
      {failedAttempt && (
        <>
          <DetailLine
            label="Failed command"
            value={request.failureDiagnostic?.evidence.commandName ?? 'Not recorded'}
          />
          <DetailLine
            label="Affected product"
            value={
              request.failureDiagnostic?.evidence.itemName ??
              request.failureDiagnostic?.evidence.sku ??
              'Not established'
            }
          />
        </>
      )}
      <DetailLine label="Recorded attempt outcome" value={outcome ?? 'Not reported'} />
      {uncertainMutationResponseCode && (
        <DetailLine
          label="Recorded ZFPLabServer response code"
          value={uncertainMutationResponseCode}
        />
      )}
      <DetailLine label="Recorded error category" value={errorCategory ?? 'Not reported'} />
      <DetailLine
        label="Technical error detail"
        value={
          (failedAttempt &&
            ('errorMessage' in failedAttempt
              ? failedAttempt.errorMessage
              : failedAttempt.errorDetails)) ||
          request.lastError?.message ||
          'Not reported.'
        }
      />
      {'deviceOutcome' in request && request.deviceOutcome && (
        <section className="api-evidence-block" aria-label="Recorded device outcome evidence">
          <h4>Recorded device outcome evidence</h4>
          {Object.entries(deviceOutcomeLabels).map(([key, label]) => {
            const value = diagnosticScalar(
              request.deviceOutcome?.[key as keyof CreditNoteDeviceOutcome],
            )
            return value === undefined ? null : <DetailLine key={key} label={label} value={value} />
          })}
        </section>
      )}
      <h4>Persisted evidence</h4>
      <DetailLine
        label="Device contact"
        value={
          confirmedReceipt
            ? 'Confirmed by persisted receipt evidence'
            : 'Not established by this API response; an attempt alone does not prove contact'
        }
      />
      <DetailLine label="Fiscal receipt outcome" value={receiptOutcomeSummary} />
      <DetailLine
        label="Zoho writeback state"
        value={request.writeback?.status ?? request.writebackStatus}
      />
      <DetailLine
        label="Zoho writeback error"
        value={
          request.writeback?.errorDetailOmitted ? 'Omitted from this response.' : 'Not reported.'
        }
      />
      <p className="api-note">
        Processing states, unknown fiscalization outcomes and writeback failures do not establish
        whether the G03 currently has an open receipt. Use the current receipt observation on the
        Device page.
      </p>
    </section>
  )
}

function InvoiceDetail({
  request,
}: {
  request: NonNullable<ReturnType<typeof useDashboardInvoiceDetailQuery>['data']>['request']
}) {
  return (
    <>
      {'invoice' in request.snapshot ? (
        <DetailSection title="Zoho invoice source snapshot">
          <DetailLine
            label="Invoice number"
            value={request.snapshot.invoice.invoiceNumber ?? 'Unavailable'}
          />
          <DetailLine label="Date" value={request.snapshot.invoice.date ?? 'Unavailable'} />
          <DetailLine label="Currency" value={request.snapshot.invoice.currency ?? 'Unavailable'} />
          <DetailLine label="Subtotal" value={request.snapshot.invoice.subtotal} />
          <DetailLine label="Tax total" value={request.snapshot.invoice.taxTotal} />
          <DetailLine label="Total" value={request.snapshot.invoice.total} />
          <p className="api-muted">
            Source line descriptions are omitted from this response; recorded quantities and amounts
            are retained.
          </p>
          <SnapshotLines
            ariaLabel="Invoice snapshot lines"
            lines={request.snapshot.invoice.lines.map((line) => ({
              name: 'Description omitted',
              quantity: line.quantity,
              rate: line.unitPrice,
              total: line.lineTotal,
            }))}
          />
        </DetailSection>
      ) : (
        <DetailSection title="Persisted fiscalization snapshot metadata">
          <DetailLine label="Snapshot present" value={request.snapshot.present ? 'Yes' : 'No'} />
          <DetailLine label="Snapshot valid" value={request.snapshot.valid ? 'Yes' : 'No'} />
          <DetailLine
            label="Snapshot version"
            value={
              request.snapshot.version === null ? 'Unavailable' : String(request.snapshot.version)
            }
          />
          <DetailLine label="Snapshot ID" value={request.snapshot.snapshotId ?? 'Unavailable'} />
        </DetailSection>
      )}
      <DetailSection title="Confirmed receipt evidence">
        {request.evidence ? (
          <>
            <DetailLine
              label="CU serial"
              value={request.evidence.cuSerialNumber}
              copyValue={request.evidence.cuSerialNumber}
            />
            <DetailLine label="CU invoice" value={request.evidence.cuInvoiceNumber} />
            <DetailLine
              label="CU receipt"
              value={request.evidence.cuReceiptNumber}
              copyValue={request.evidence.cuReceiptNumber}
            />
            <DetailLine
              label="Evidence time"
              value={new Date(request.evidence.fiscalizedAtUtc).toLocaleString()}
            />
            <DetailLine
              label="Evidence source"
              value="Tremol G03 persisted electronic journal + close receipt"
            />
            <a
              className="api-link"
              href={request.evidence.qrVerificationUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open persisted QR verification URL <ExternalLink size={13} />
            </a>
          </>
        ) : (
          <Availability
            title="No confirmed receipt evidence"
            description="A request status alone does not confirm a fiscal receipt."
          />
        )}
      </DetailSection>
      <DetailSection title="Zoho writeback">
        <DetailLine label="Status" value={request.writeback?.status ?? request.writebackStatus} />
        <DetailLine
          label="Written custom fields"
          value={
            request.writeback?.writtenCustomFieldIds.join(', ') ||
            'No successful field list persisted'
          }
        />
        <DetailLine
          label="Fields not written"
          value="No per-field failure list is exposed by the middleware contract."
        />
        <DetailLine
          label="Retry count"
          value={
            request.writeback ? String(request.writeback.retryCount) : 'No operation persisted'
          }
        />
        <DetailLine
          label="Last update"
          value={
            request.writeback
              ? new Date(request.writeback.updatedAt).toLocaleString()
              : 'No writeback operation persisted'
          }
        />
        <DetailLine
          label="Error category"
          value={request.writeback?.errorCategory ? 'Omitted from this response.' : 'Not reported.'}
        />
        <WritebackRecovery kind="invoice" requestId={request.requestId} />
      </DetailSection>
      <DetailSection title="eTIMS reconciliation">
        <DetailLine label="Status" value={request.etims?.status ?? 'Not available'} />
        <DetailLine
          label="Reconciliation required"
          value={request.etims ? String(request.etims.reconciliationRequired) : 'Unknown'}
        />
        {request.etims?.attempts.map((attempt) => (
          <article className="api-attempt-card" key={attempt.attemptNumber}>
            <h4>
              {attempt.attemptType ? `${attempt.attemptType} ` : 'eTIMS '}attempt{' '}
              {attempt.attemptNumber}
            </h4>
            {attempt.outcome && (
              <DetailLine label="eTIMS attempt outcome" value={attempt.outcome} />
            )}
            <DetailLine label="Started" value={new Date(attempt.startedAt).toLocaleString()} />
            <DetailLine
              label="Completed"
              value={
                attempt.completedAt
                  ? new Date(attempt.completedAt).toLocaleString()
                  : 'Not completed'
              }
            />
            <DetailLine label="Additional attempt detail" value="Omitted from this response." />
          </article>
        ))}
      </DetailSection>
      <DetailSection title="Manual review">
        <span className="api-muted">
          Manual-review cases are reported separately from this request detail.{' '}
          <Link to="/manual-review">Open manual-review operations</Link>.
        </span>
      </DetailSection>
      <DetailSection title="Request timeline">
        {request.timeline.length ? (
          <Timeline
            items={request.timeline.map((event) => ({
              at: event.timestamp,
              title: event.event,
              detail: event.status,
              status: event.status,
            }))}
          />
        ) : (
          <p className="api-muted">No timeline events were included in this response.</p>
        )}
      </DetailSection>
    </>
  )
}

function CreditNoteDetail({
  request,
}: {
  request: NonNullable<ReturnType<typeof useDashboardCreditNoteDetailQuery>['data']>['request']
}) {
  return (
    <>
      <DetailSection title="Credit-note request snapshot">
        <DetailLine
          label="Credit-note number"
          value={request.snapshot.documentNumber ?? 'Unavailable'}
        />
        <DetailLine label="Date" value={request.snapshot.date ?? 'Unavailable'} />
        <DetailLine label="Currency" value={request.snapshot.currency ?? 'Unavailable'} />
        <DetailLine label="Subtotal" value={request.snapshot.subtotal ?? 'Unavailable'} />
        <DetailLine label="Tax total" value={request.snapshot.taxTotal ?? 'Unavailable'} />
        <DetailLine label="Total" value={request.snapshot.amount ?? 'Unavailable'} />
        <p className="api-muted">
          Source line descriptions are omitted from this response; recorded quantities and amounts
          are retained.
        </p>
        <SnapshotLines
          lines={request.snapshot.lines.map((line) => ({
            name: 'Description omitted',
            quantity: line.quantity ?? '—',
            rate: line.rate ?? '—',
            total: line.lineAmount ?? '—',
          }))}
        />
      </DetailSection>
      <DetailSection title="Original invoice relationship">
        <DetailLine
          label="Invoice number"
          value={request.originalInvoice.invoiceNumber ?? 'Unavailable'}
        />
        <DetailLine
          label="Zoho invoice ID"
          value={request.originalInvoice.zohoInvoiceId ?? 'Unavailable'}
        />
        <DetailLine
          label="Original CU receipt"
          value={request.originalInvoice.cuReceiptNumber ?? 'Unavailable'}
        />
      </DetailSection>
      <DetailSection title="Confirmed credit-note receipt">
        {request.evidence ? (
          <>
            <DetailLine
              label="CU serial"
              value={request.evidence.cuSerialNumber ?? 'Unavailable'}
              copyValue={request.evidence.cuSerialNumber ?? undefined}
            />
            <DetailLine
              label="CU receipt"
              value={request.evidence.receiptNumber}
              copyValue={request.evidence.receiptNumber}
            />
            <DetailLine
              label="Confirmed at"
              value={new Date(request.evidence.fiscalizedAt).toLocaleString()}
            />
            <a className="api-link" href={request.evidence.qrCode} target="_blank" rel="noreferrer">
              Open persisted QR verification URL <ExternalLink size={13} />
            </a>
          </>
        ) : (
          <Availability
            title="No confirmed receipt evidence"
            description="Receipt number and QR are shown only when persisted evidence exists."
          />
        )}
      </DetailSection>
      <DetailSection title="Zoho writeback">
        <DetailLine label="Status" value={request.writeback?.status ?? request.writebackStatus} />
        <DetailLine
          label="Written custom fields"
          value={
            request.writeback?.writtenCustomFieldIds.join(', ') ||
            'No successful field list persisted'
          }
        />
        <DetailLine
          label="Fields not written"
          value="No per-field failure list is exposed by the middleware contract."
        />
        <DetailLine
          label="Last update"
          value={
            request.writeback
              ? new Date(request.writeback.updatedAt).toLocaleString()
              : 'No writeback operation persisted'
          }
        />
        <DetailLine
          label="Error category"
          value={
            request.writeback?.errorDetailOmitted ? 'Omitted from this response.' : 'Not reported.'
          }
        />
        <WritebackRecovery kind="credit-note" requestId={request.requestId} />
      </DetailSection>
      <DetailSection title="Persisted diagnostics">
        {request.diagnostics.length ? (
          request.diagnostics.map((entry, index) => (
            <div className="api-timeline-item" key={index}>
              <time>
                {entry.collectedAt
                  ? new Date(entry.collectedAt).toLocaleString()
                  : 'Timestamp unavailable'}
              </time>
              <strong>Diagnostic record</strong>
              <span>
                {entry.hasPersistedEvidence
                  ? 'Persisted evidence available'
                  : 'No persisted command evidence'}
              </span>
            </div>
          ))
        ) : (
          <span className="api-muted">No diagnostic records persisted.</span>
        )}
      </DetailSection>
      <DetailSection title="Persisted request timeline">
        <Timeline
          items={[
            {
              at: request.createdAt,
              title: 'Request received',
              detail: 'Persisted credit-note request',
              status: 'persisted',
            },
            ...request.attempts.flatMap((attempt) => [
              {
                at: attempt.startedAt,
                title: `Device attempt ${attempt.attemptNumber}${attempt.stage ? ` · ${attempt.stage}` : ''}`,
                detail: 'Unrestricted technical text omitted from this response.',
                status: attempt.status ?? 'unknown',
              },
              ...(attempt.completedAt
                ? [
                    {
                      at: attempt.completedAt,
                      title: `Device attempt ${attempt.attemptNumber} completed`,
                      detail: 'Unrestricted technical text omitted from this response.',
                      status: attempt.status ?? 'unknown',
                    },
                  ]
                : []),
            ]),
            ...(request.evidence
              ? [
                  {
                    at: request.evidence.fiscalizedAt,
                    title: 'Receipt evidence confirmed',
                    detail: request.evidence.receiptNumber,
                    status: 'confirmed',
                  },
                ]
              : []),
            ...(request.writeback?.completedAt
              ? [
                  {
                    at: request.writeback.completedAt,
                    title: 'Zoho writeback completed',
                    detail: request.writeback.status,
                    status: request.writeback.status,
                  },
                ]
              : []),
          ]}
        />
      </DetailSection>
    </>
  )
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="api-detail-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function DetailLine({
  label,
  value,
  copyValue,
}: {
  label: string
  value: string
  copyValue?: string
}) {
  return (
    <div className="api-detail-line">
      <span>{label}</span>
      <strong>{value || 'Unavailable'}</strong>
      {copyValue && (
        <button onClick={() => copy(copyValue)} aria-label={`Copy ${label}`}>
          <Clipboard size={13} />
        </button>
      )}
    </div>
  )
}

function SnapshotLines({
  lines,
  ariaLabel = 'Credit-note snapshot lines',
}: {
  lines: Array<{ name: string; quantity: string; rate: string; total: string }>
  ariaLabel?: string
}) {
  return (
    <div className="api-snapshot-lines" tabIndex={0} role="region" aria-label={ariaLabel}>
      <table aria-label={ariaLabel}>
        <thead>
          <tr>
            <th scope="col">Line item</th>
            <th scope="col">Qty</th>
            <th scope="col">Rate</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={`${line.name}-${index}`}>
              <td title={line.name}>{line.name}</td>
              <td>{line.quantity}</td>
              <td>{line.rate}</td>
              <td>
                <strong>{line.total}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Timeline({
  items,
}: {
  items: Array<{ at: string; title: string; detail: string; status: string }>
}) {
  return items.length ? (
    <div className="api-timeline">
      {items
        .slice()
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
        .map((item, index) => (
          <div className="api-timeline-item" key={`${item.at}-${index}`}>
            <time>{new Date(item.at).toLocaleString()}</time>
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
          </div>
        ))}
    </div>
  ) : (
    <span className="api-muted">No persisted timeline events.</span>
  )
}

export function ApiDevice({ embedded = false }: { embedded?: boolean } = {}) {
  const device = useDashboardDeviceDiagnosticsQuery()
  const services = useDashboardServiceHealthQuery()
  return (
    <>
      {!embedded && (
        <Heading
          title="G03 Device"
          description="Read-only endpoint diagnostics with device health and fiscal readiness kept explicitly separate."
        />
      )}
      <div className="api-source-note">
        <ShieldAlert size={15} /> Network reachability is not physical device health, KRA/eTIMS
        pairing, or fiscalization readiness.
      </div>
      <div className="api-dashboard-grid">
        <Panel title="Device diagnostics" subtitle="Current middleware diagnostic snapshot">
          <DataState
            isLoading={device.isLoading}
            isError={device.isError}
            error={device.error}
            refetch={device.refetch}
          />
          {device.data && (
            <div className="api-health-list">
              <HealthRow
                label="ZFPLabServer endpoint"
                value={device.data.endpointReachability.status}
                detail={
                  device.data.checkedAt
                    ? `Checked ${new Date(device.data.checkedAt).toLocaleString()}`
                    : 'No check timestamp'
                }
              />
              <HealthRow label="Physical device health" value={device.data.physicalHealth.status} />
              <HealthRow
                label="Fiscalization readiness"
                value={device.data.fiscalizationReadiness.status}
              />
              <HealthRow label="eTIMS pairing" value={device.data.etimsPairing.status} />
              <HealthRow
                label="Device identity / version"
                value={device.data.deviceIdentity.status}
                detail={device.data.deviceIdentity.reason}
              />
              <HealthRow label="Serial number" value={device.data.serialNumber ?? 'unavailable'} />
              <HealthRow
                label="Last communication"
                value={device.data.lastCommunication.status}
                detail={
                  device.data.lastCommunication.lastCommunicationAt
                    ? new Date(device.data.lastCommunication.lastCommunicationAt).toLocaleString()
                    : 'No communication timestamp is exposed'
                }
              />
              <HealthRow label="Health history" value={device.data.healthHistory.status} />
            </div>
          )}
        </Panel>
        <Panel
          title="Middleware dependencies"
          subtitle="Current database check and process-local metrics"
        >
          <DataState
            isLoading={services.isLoading}
            isError={services.isError}
            error={services.error}
            refetch={services.refetch}
          />
          {services.data && (
            <div className="api-health-list">
              <HealthRow
                label="Middleware API"
                value={services.data.middlewareApi.status}
                detail={`Current process uptime ${formatDuration(services.data.middlewareApi.processUptimeSeconds)}`}
              />
              <HealthRow label="Database" value={services.data.database.status} />
              <HealthRow
                label="ZFPLabServer endpoint"
                value={services.data.zfplabserverEndpoint.status}
                detail="Not probed by dashboard requests to avoid device commands."
              />
              <HealthRow
                label="G03 communication"
                value={services.data.g03Communication.status}
                detail="Not probed by dashboard requests."
              />
              <HealthRow label="Physical device" value={services.data.physicalDevice.status} />
              <HealthRow label="Zoho Books" value={services.data.zohoBooks.status} />
              <HealthRow label="eTIMS" value={services.data.etims.status} />
              <HealthRow label="Historical middleware uptime" value="unavailable" />
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}

type WritebackRow = { kind: RecordKind; row: DashboardInvoiceItem | DashboardCreditNoteItem }
export function ApiWriteback({ range }: { range: GlobalDateRange }) {
  return localMockApiEnabled ? <LegacyApiWriteback range={range} /> : <ApiWritebackOperations />
}

function LegacyApiWriteback({ range }: { range: GlobalDateRange }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<
    '' | DashboardInvoiceWritebackFilter | DashboardCreditNoteWritebackStatus
  >('')
  const [kind, setKind] = useState<'all' | RecordKind>('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<SelectedRecord | null>(null)
  const searchValue = useDebounced(search.trim())
  const windowRange = useRollingDateRange(range)
  useEffect(() => setPage(1), [searchValue, status, kind, range])
  // A merged cross-type page needs a shared backend ordering contract. Until
  // that exists, the all-types view shows the first authorized page from each source;
  // choosing a document type enables truthful server pagination.
  const requestPage = kind === 'all' ? 1 : page
  const invoices = useDashboardInvoiceListQuery(
    {
      page: requestPage,
      pageSize: 25,
      search: searchValue || undefined,
      writebackStatus: status ? (status as DashboardInvoiceWritebackFilter) : undefined,
      ...windowRange,
    },
    kind !== 'credit_note',
  )
  const creditNotes = useDashboardCreditNoteListQuery(
    {
      page: requestPage,
      pageSize: 25,
      search: searchValue || undefined,
      writebackState: status
        ? status === 'not_attempted'
          ? 'NOT_STARTED'
          : status.toUpperCase()
        : undefined,
      ...windowRange,
    },
    kind !== 'invoice',
  )
  const records: WritebackRow[] = [
    ...(kind !== 'credit_note'
      ? (invoices.data?.items ?? []).map((row) => ({ kind: 'invoice' as const, row }))
      : []),
    ...(kind !== 'invoice'
      ? (creditNotes.data?.items ?? []).map((row) => ({ kind: 'credit_note' as const, row }))
      : []),
  ].sort((a, b) => Date.parse(b.row.updatedAt) - Date.parse(a.row.updatedAt))
  const loading =
    (kind !== 'credit_note' && invoices.isLoading) || (kind !== 'invoice' && creditNotes.isLoading)
  const invoiceError = kind !== 'credit_note' && invoices.isError
  const creditNoteError = kind !== 'invoice' && creditNotes.isError
  const writebackOptions =
    kind === 'credit_note'
      ? ['not_attempted', 'pending', 'in_progress', 'succeeded', 'failed', 'outcome_unknown']
      : ['not_attempted', 'in_progress', 'succeeded', 'failed', 'outcome_unknown']
  const listing = useDashboardWritebacksQuery()
  return (
    <>
      <Heading
        title="Writeback"
        description={
          localMockApiEnabled
            ? 'Illustrative writeback states derived from local invoice and credit-note fixtures.'
            : 'Persisted invoice and credit-note writeback state derived from fiscalization records.'
        }
        action={<Freshness value={invoices.lastUpdatedAt ?? creditNotes.lastUpdatedAt} />}
      />
      <div className="api-source-note">
        <RefreshCw size={15} />{' '}
        {localMockApiEnabled
          ? 'DEMO ONLY: rows below are fictional local request fixtures; no writeback is performed.'
          : `Dedicated aggregate writeback listing is ${listing.data?.availability === 'unavailable' ? 'not available' : 'being checked'}. Rows below are request records from the authenticated fiscalization APIs; the view does not perform writeback.`}
      </div>
      <Panel
        title="Writeback outcomes"
        subtitle="Search is server-side; export and pagination cover loaded authorized records only"
        className="api-table-panel"
      >
        <div className="api-toolbar">
          <label className="api-search">
            <Search size={15} />
            <input
              aria-label="Search writebacks"
              placeholder="Document, Zoho ID or request ID"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="api-filter">
            <span>
              <Filter size={14} aria-hidden="true" /> Status
            </span>
            <select
              aria-label="Writeback status"
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              <option value="">All writeback states</option>
              {writebackOptions.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="api-filter">
            <span>Document</span>
            <select
              aria-label="Document type"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as typeof kind)
                setStatus('')
                setPage(1)
              }}
            >
              <option value="all">All</option>
              <option value="invoice">Invoices</option>
              <option value="credit_note">Credit notes</option>
            </select>
          </label>
          <button
            className="button secondary api-export"
            onClick={() =>
              downloadCsv('zohoarmco-writeback-page.csv', recordCsv(records.map(({ row }) => row)))
            }
            disabled={!records.length}
          >
            <Download size={14} /> Export page
          </button>
        </div>
        {invoiceError && (
          <DataState
            isLoading={false}
            isError
            hasData={Boolean(invoices.data)}
            error={invoices.error}
            refetch={invoices.refetch}
          />
        )}
        {creditNoteError && (
          <DataState
            isLoading={false}
            isError
            hasData={Boolean(creditNotes.data)}
            error={creditNotes.error}
            refetch={creditNotes.refetch}
          />
        )}
        {loading && !records.length && (
          <DataState isLoading isError={false} error={null} refetch={() => undefined} />
        )}
        {records.length ? (
          <div
            className="table-wrap api-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Writeback history"
          >
            <table className="data-table api-data-table" aria-label="Writeback outcomes">
              <thead>
                <tr>
                  <th scope="col">Document</th>
                  <th scope="col">Type</th>
                  <th scope="col">Fiscalization request</th>
                  <th scope="col">Writeback</th>
                  <th scope="col">Transmission</th>
                  <th scope="col">Receipt evidence</th>
                  <th scope="col">Updated</th>
                </tr>
              </thead>
              <tbody>
                {records.map(({ kind: recordKind, row }) => (
                  <tr
                    key={row.requestId}
                    className="api-click-row"
                    tabIndex={0}
                    onClick={() => setSelected({ kind: recordKind, id: row.requestId })}
                    onKeyDown={(event) =>
                      event.key === 'Enter' && setSelected({ kind: recordKind, id: row.requestId })
                    }
                  >
                    <td>
                      <Link
                        className="document-number"
                        to={documentRoutePath(recordKind, row.zohoDocumentId) ?? '/fiscalization'}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Open ${recordKind === 'invoice' ? 'invoice' : 'credit note'} details for ${row.documentNumber ?? row.zohoDocumentId}`}
                      >
                        {row.documentNumber ?? 'Number unavailable'}
                      </Link>
                      <small>{row.zohoDocumentId}</small>
                    </td>
                    <td>{recordKind.replace('_', ' ')}</td>
                    <td>
                      <code>{row.requestId}</code>
                      <small>{row.attemptCount} attempts</small>
                    </td>
                    <td>
                      <StatusBadge value={row.writebackStatus} />
                    </td>
                    <td>
                      <StatusBadge value={transmissionDisplayValue(row)} />
                    </td>
                    <td>
                      {row.confirmedReceiptEvidence ? (
                        <StatusBadge value="confirmed evidence" />
                      ) : (
                        'No receipt evidence'
                      )}
                    </td>
                    <td>{new Date(row.updatedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !loading &&
          !invoiceError &&
          !creditNoteError && (
            <Availability
              kind="empty"
              title="No matching writeback records"
              description="The selected filters returned no persisted invoice or credit-note requests."
            />
          )
        )}
        {kind === 'all' && !loading && (
          <p className="api-note">
            All types shows the first 25 records from each source. Select Invoices or Credit notes
            for server-side pagination.
          </p>
        )}
        {!loading && kind === 'invoice' && invoices.data && (
          <Pagination
            page={page}
            pages={Math.max(1, Math.ceil(invoices.data.total / 25))}
            pageSize={25}
            total={invoices.data.total}
            onPage={setPage}
          />
        )}
        {!loading && kind === 'credit_note' && creditNotes.data && (
          <Pagination
            page={page}
            pages={Math.max(1, Math.ceil(creditNotes.data.total / 25))}
            pageSize={25}
            total={creditNotes.data.total}
            onPage={setPage}
          />
        )}
      </Panel>
      <AnimatePresence>
        {selected && <RecordDrawer selected={selected} onClose={() => setSelected(null)} />}
      </AnimatePresence>
    </>
  )
}

export function ApiMonitoring({ range = '24h' }: { range?: GlobalDateRange }) {
  return localMockApiEnabled ? (
    <LegacyApiMonitoring />
  ) : (
    <ApiOperationsHome>
      <ApiOverview range={range} view="monitoring" />
    </ApiOperationsHome>
  )
}

function LegacyApiMonitoring() {
  const [page, setPage] = useState(1)
  const reviews = useDashboardManualReviewQuery({ page, pageSize: 25 })
  const reconciliation = useDashboardReconciliationQuery()
  const capabilities = useDashboardCapabilitiesQuery()
  const services = useDashboardServiceHealthQuery()
  const manual = reviews.data
  const unavailableCaps = capabilities.data?.capabilities
  return (
    <>
      <Heading
        title="Monitoring"
        description={
          localMockApiEnabled
            ? 'Illustrative local review fixtures and explicit unavailable states for queue, event, and reconciliation feeds.'
            : 'Persisted manual-review cases and explicit availability for queue, event, and reconciliation feeds.'
        }
        action={<Freshness value={reviews.lastUpdatedAt} />}
      />
      <div className="api-dashboard-grid api-monitoring-grid">
        <Panel
          title="Manual review"
          subtitle={
            localMockApiEnabled
              ? 'Fictional local demo cases'
              : 'Open cases from persisted middleware review records'
          }
        >
          <DataState
            isLoading={reviews.isLoading}
            isError={reviews.isError}
            hasData={Boolean(reviews.data)}
            error={reviews.error}
            refetch={reviews.refetch}
          />
          {manual &&
            (manual.items.length ? (
              <div className="api-review-list">
                {manual.items.map((item) => (
                  <article key={item.id} className="api-review-card">
                    <div className="api-review-top">
                      <div>
                        <strong>{item.reason ?? 'No reason recorded.'}</strong>
                        <small>
                          Request <code>{item.requestId}</code>
                        </small>
                      </div>
                      <StatusBadge value={item.status} />
                    </div>
                    <p>
                      Observed state: {item.observedState} ·{' '}
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                    {item.decisions.map((decision) => (
                      <div className="api-timeline-item" key={decision.sequence}>
                        <time>{new Date(decision.recordedAt).toLocaleString()}</time>
                        <strong>{decision.resolution}</strong>
                        <span>{decision.reason}</span>
                      </div>
                    ))}
                  </article>
                ))}
                <ManualReviewPagination
                  page={page}
                  hasMore={page * manual.pageSize < manual.total}
                  itemCount={manual.items.length}
                  onPage={setPage}
                />
                <p className="api-note">
                  {manual.total} persisted review {manual.total === 1 ? 'case' : 'cases'}.
                </p>
              </div>
            ) : (
              <Availability
                kind="empty"
                title="No unresolved review cases on this page"
                description="The authenticated manual-review read returned no unresolved cases."
              />
            ))}
        </Panel>
        <div className="api-monitoring-stack">
          <Panel
            title="Middleware telemetry"
            subtitle="In-process metrics; counters reset when the process restarts"
          >
            <p className="api-note">
              <Link to="/health">Open system health and middleware telemetry</Link>
            </p>
            <DataState
              isLoading={services.isLoading}
              isError={services.isError}
              error={services.error}
              refetch={services.refetch}
            />
            {services.data && (
              <div className="api-health-list">
                <HealthRow
                  label="Middleware process uptime"
                  value={formatDuration(services.data.middlewareApi.processUptimeSeconds)}
                />
                <HealthRow
                  label="Gateway"
                  value={services.data.gateway.status}
                  detail={
                    services.data.gateway.lastSuccessfulCommunicationAt
                      ? `Last successful communication ${new Date(services.data.gateway.lastSuccessfulCommunicationAt).toLocaleString()}`
                      : 'Last successful communication unavailable'
                  }
                />
                <HealthRow
                  label="Mean HTTP response duration"
                  value={
                    services.data.observability?.httpDurationMs.count
                      ? `${Math.round(services.data.observability.httpDurationMs.sum / services.data.observability.httpDurationMs.count)} ms`
                      : services.data.observability
                        ? 'No observations'
                        : 'Unavailable'
                  }
                  detail={
                    services.data.observability
                      ? `${services.data.observability.httpDurationMs.count} observations since process start`
                      : 'Telemetry was not returned by middleware'
                  }
                />
                {services.data.observability ? (
                  Object.entries(services.data.observability.jobs).map(([name, job]) => (
                    <HealthRow
                      key={name}
                      label={name.replaceAll('_', ' ')}
                      value={job.running ? 'running' : 'not running'}
                      detail={`${job.runs} runs · ${job.failures} failures${job.lastSuccessAt ? ` · last success ${new Date(job.lastSuccessAt).toLocaleString()}` : ''}`}
                    />
                  ))
                ) : (
                  <p className="api-note">Operational metrics are not configured.</p>
                )}
              </div>
            )}
          </Panel>
          <Panel title="Queue depth" subtitle="Mutation-free queue telemetry">
            {' '}
            <CapabilityMessage
              status={unavailableCaps?.queueDepth?.status}
              reason={unavailableCaps?.queueDepth?.reason}
              title="Queue data not exposed"
            />
          </Panel>
          <Panel title="System events" subtitle="Persisted event stream">
            <Link className="panel-link" to={`/events#${operationalLogsId}`}>
              View Middleware and Gateway logs
            </Link>
            <CapabilityMessage
              status={unavailableCaps?.systemEvents?.status}
              reason={unavailableCaps?.systemEvents?.reason}
              title="Event feed not exposed"
            />
          </Panel>
          <Panel
            title="Reconciliation collection"
            subtitle="Request-level state is available in record detail"
          >
            <CapabilityMessage
              status={reconciliation.data?.availability ?? unavailableCaps?.reconciliation?.status}
              reason={reconciliation.data?.reason ?? unavailableCaps?.reconciliation?.reason}
              title="No complete reconciliation listing"
            />
          </Panel>
        </div>
      </div>
    </>
  )
}

function CapabilityMessage({
  status,
  reason,
  title,
}: {
  status?: string
  reason?: string | null
  title: string
}) {
  return (
    <div className="api-capability">
      <StatusBadge value={status ?? 'unavailable'} />
      <strong>{title}</strong>
      <p>
        {reason ?? 'The middleware does not expose a verified read contract for this collection.'}
      </p>
    </div>
  )
}

export function ApiSettings() {
  const auth = useAuth()
  const capabilities = useDashboardCapabilitiesQuery()
  const identity = auth.user
  return (
    <>
      <Heading
        title="Settings"
        description="Display-only connection, user session, and data refresh information."
      />
      <div className="settings-grid api-settings-grid">
        <Panel
          title="User session"
          subtitle="Identity and authorization are validated by the dashboard API"
        >
          <div className="api-settings-content">
            <DetailLine label="Name" value={identity?.name ?? 'No authenticated identity'} />
            <DetailLine label="Email" value={identity?.email ?? 'Unavailable'} />
            <DetailLine label="Role" value={identity?.role ?? 'Not supplied'} />
            <DetailLine label="Session state" value={auth.sessionState} />
            <DetailLine label="Auth adapter" value={auth.adapter} />
          </div>
        </Panel>
        <Panel title="API connection" subtitle="Public connection metadata only">
          <div className="api-settings-content">
            <DetailLine
              label="Data mode"
              value={
                localMockApiEnabled ? 'Local fixture API · DEMO' : 'Authenticated dashboard gateway'
              }
            />
            <DetailLine label="API base URL" value={apiOriginLabel()} />
            <DetailLine
              label="Dashboard API auth"
              value={
                auth.adapter === 'google-oidc'
                  ? 'Signed dashboard session cookie'
                  : 'Not configured'
              }
            />
            <DetailLine
              label="Refresh interval"
              value={`${Math.round(refreshIntervalMs / 1000)} seconds`}
            />
            <DetailLine
              label="HTTPS"
              value={window.location.protocol === 'https:' ? 'Enabled' : 'Disabled for this origin'}
            />
          </div>
        </Panel>
        <Panel title="Read contract availability" subtitle="Server-reported capabilities">
          <DataState
            isLoading={capabilities.isLoading}
            isError={capabilities.isError}
            error={capabilities.error}
            refetch={capabilities.refetch}
          />
          {capabilities.data && (
            <div className="api-health-list">
              {Object.entries(capabilities.data.capabilities).map(([key, value]) => (
                <HealthRow
                  key={key}
                  label={key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}
                  value={value.status}
                  detail={value.reason ?? value.source}
                />
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}

function apiOriginLabel() {
  return 'Same-origin /api gateway'
}

export function ApiNotifications() {
  const reviews = useDashboardManualReviewQuery({ page: 1, pageSize: 8 })
  const items = reviews.data?.items ?? []
  return (
    <div className="api-notification-content">
      {reviews.isLoading ? (
        <span>Checking persisted manual-review cases…</span>
      ) : reviews.isError ? (
        <span>Manual-review alerts could not be loaded.</span>
      ) : items.length ? (
        items.map((item) => (
          <div key={item.id}>
            <AlertTriangle size={14} />
            <span>
              <strong>Manual review required</strong>
              <small>
                {item.reason ?? 'No reason recorded.'} · {new Date(item.updatedAt).toLocaleString()}
              </small>
            </span>
          </div>
        ))
      ) : (
        <span>No unresolved manual-review cases.</span>
      )}
    </div>
  )
}
