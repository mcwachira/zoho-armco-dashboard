import type { DashboardCreditNoteItem, DashboardInvoiceItem, DashboardOverview } from './schemas'

type AvailableOverview = Extract<DashboardOverview, { availability: 'available' }>
type StatusCounts = Record<string, number>

function readCounts(counts: StatusCounts, total: number, requireComplete = true) {
  const normalized = new Map<string, number>()
  let groupedTotal = 0
  for (const [key, value] of Object.entries(counts)) {
    const status = key.trim().toLowerCase()
    normalized.set(status, (normalized.get(status) ?? 0) + value)
    groupedTotal += value
  }
  if (
    !Number.isSafeInteger(groupedTotal) ||
    groupedTotal > total ||
    (requireComplete && groupedTotal !== total)
  )
    return null
  return (...statuses: string[]) =>
    statuses.reduce((sum, status) => sum + (normalized.get(status.toLowerCase()) ?? 0), 0)
}

function add(left: number | undefined | null, right: number | undefined | null) {
  if (left == null || right == null) return null
  const total = left + right
  return Number.isSafeInteger(total) ? total : null
}

function receiptCountFor(requests: { confirmedReceiptCount: number; totalRequests: number }) {
  return requests.confirmedReceiptCount <= requests.totalRequests
    ? requests.confirmedReceiptCount
    : null
}

export function overviewMetrics({ metrics }: AvailableOverview) {
  const { invoices, creditNotes } = metrics
  const invoiceState = readCounts(invoices.requestsByStatus, invoices.totalRequests)
  const creditNoteState = readCounts(creditNotes.requestsByState, creditNotes.totalRequests)
  const invoiceWriteback = readCounts(invoices.writebackByStatus, invoices.totalRequests)
  const creditNoteWriteback = readCounts(creditNotes.writebackByStatus, creditNotes.totalRequests)
  const invoiceReconciliation = readCounts(invoices.reconciliationByStatus, invoices.totalRequests)
  const invoiceTransmission = readCounts(
    invoices.transmissionByStatus,
    invoices.totalRequests,
    false,
  )
  const confirmedInvoices = receiptCountFor(invoices)
  const confirmedCreditNotes = receiptCountFor(creditNotes)
  const requestTotal = add(invoices.totalRequests, creditNotes.totalRequests)
  const confirmedReceipts = add(confirmedInvoices, confirmedCreditNotes)
  const succeededWritebacks = add(
    invoiceWriteback?.('succeeded'),
    creditNoteWriteback?.('succeeded'),
  )
  const failedWritebacks = add(invoiceWriteback?.('failed'), creditNoteWriteback?.('failed'))
  const unknownWritebacks = add(
    invoiceWriteback?.('outcome_unknown'),
    creditNoteWriteback?.('outcome_unknown'),
  )
  const writebacksWithKnownResults = add(succeededWritebacks, failedWritebacks)
  const confirmedTransmission = invoiceTransmission?.('TRANSMISSION_CONFIRMED') ?? null
  const pendingTransmission = invoiceTransmission?.('TRANSMISSION_PENDING') ?? null

  return {
    requestTotal,
    confirmedInvoices,
    confirmedCreditNotes,
    confirmedReceipts,
    receiptConfirmationRate:
      requestTotal && confirmedReceipts !== null
        ? Math.round((confirmedReceipts / requestTotal) * 100)
        : null,
    completed: add(invoiceState?.('Succeeded'), creditNoteState?.('COMPLETED')),
    failed: add(invoiceState?.('Failed'), creditNoteState?.('FAILED')),
    uncertain: add(invoiceState?.('OutcomeUnknown'), creditNoteState?.('RECONCILIATION_REQUIRED')),
    pending: add(
      invoiceState?.('Pending', 'InProgress'),
      creditNoteState?.(
        'PENDING',
        'VALIDATING',
        'READY',
        'IN_PROGRESS',
        'DEVICE_OPEN_CONFIRMED',
        'ITEMS_REGISTERED',
        'CLOSE_PENDING',
      ),
    ),
    reconciliationInvoices: invoiceReconciliation?.('reconciliation_required') ?? null,
    reconciliationCreditNotes: creditNoteState?.('RECONCILIATION_REQUIRED') ?? null,
    succeededWritebacks,
    failedWritebacks,
    unknownWritebacks,
    writebackIssues: add(failedWritebacks, unknownWritebacks),
    pendingWritebacks: add(
      invoiceWriteback?.('pending', 'in_progress'),
      creditNoteWriteback?.('pending', 'in_progress'),
    ),
    writebacksWithKnownResults,
    writebackSuccessRate:
      writebacksWithKnownResults && succeededWritebacks !== null
        ? Math.round((succeededWritebacks / writebacksWithKnownResults) * 100)
        : null,
    confirmedTransmission,
    pendingTransmission,
    unknownTransmission:
      confirmedTransmission === null || pendingTransmission === null
        ? null
        : invoices.totalRequests - confirmedTransmission - pendingTransmission,
  }
}

const nairobiCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Nairobi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function overviewDateLabel(timestamp: string) {
  const parts = nairobiCalendar.formatToParts(new Date(timestamp))
  return ['year', 'month', 'day']
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join('-')
}

type Request = DashboardInvoiceItem | DashboardCreditNoteItem

export function overviewRequestTone(
  status: Request['fiscalizationStatus'],
): 'good' | 'bad' | 'warn' {
  if (status === 'Succeeded' || status === 'FISCALIZED' || status === 'COMPLETED') return 'good'
  if (status === 'Failed' || status === 'FAILED') return 'bad'
  return 'warn'
}

export const recentOverviewPageSize = 25

type RecentRequestPage = { page: number; pageSize: number; total: number; items: Request[] }

export function recentOverviewRequests(
  pages: (RecentRequestPage | undefined)[],
  { createdFrom, createdTo }: { createdFrom: string; createdTo: string },
) {
  const start = Date.parse(createdFrom)
  const end = Date.parse(createdTo)
  const unique = new Map<string, Request>()
  let inconsistent = false
  let truncated = false

  for (const page of pages) {
    if (!page) continue
    if (
      page.page !== 1 ||
      page.pageSize !== recentOverviewPageSize ||
      page.items.length > Math.min(page.pageSize, page.total)
    ) {
      inconsistent = true
      continue
    }
    inconsistent ||= page.items.length < Math.min(page.pageSize, page.total)
    truncated ||= page.total > page.pageSize
    for (const item of page.items) {
      const createdAt = Date.parse(item.createdAt)
      if (createdAt < start || createdAt > end) {
        inconsistent = true
        continue
      }
      const key = `${item.documentType}:${item.requestId}`
      const previous = unique.get(key)
      if (previous) inconsistent = true
      if (!previous || Date.parse(item.updatedAt) > Date.parse(previous.updatedAt))
        unique.set(key, item)
    }
  }

  const rows = [...unique.values()].sort((left, right) => {
    return (
      Date.parse(right.updatedAt) - Date.parse(left.updatedAt) ||
      left.requestId.localeCompare(right.requestId) ||
      left.documentType.localeCompare(right.documentType)
    )
  })
  return { rows: rows.slice(0, 6), inconsistent, truncated }
}
