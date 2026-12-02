import { describe, expect, it } from 'vitest'
import { mockCreditNotes, mockInvoices, mockOverview } from './mock-api-fixtures'
import {
  overviewDateLabel,
  overviewMetrics,
  overviewRequestTone,
  recentOverviewRequests,
} from './overview-metrics'

const createdFrom = '2026-11-01T00:00:00.000+03:00'
const createdTo = '2026-11-18T23:59:59.999+03:00'

function aggregateFixture() {
  const overview = mockOverview(createdFrom, createdTo)
  if (overview.availability !== 'available') throw new Error('An available fixture is required')
  return overview
}

describe('authoritative Overview aggregates', () => {
  it('keeps receipts, execution, transmission, reconciliation, and writeback outcomes separate', () => {
    const overview = aggregateFixture()
    overview.metrics = {
      invoices: {
        totalRequests: 10,
        requestsByStatus: { Succeeded: 4, Failed: 1, Pending: 2, InProgress: 1, OutcomeUnknown: 2 },
        confirmedReceiptCount: 3,
        transmissionByStatus: { TRANSMISSION_CONFIRMED: 3, TRANSMISSION_PENDING: 4 },
        reconciliationByStatus: { accepted: 3, reconciliation_required: 2, not_configured: 5 },
        writebackByStatus: {
          succeeded: 2,
          pending: 2,
          failed: 1,
          outcome_unknown: 2,
          not_attempted: 3,
        },
      },
      creditNotes: {
        totalRequests: 8,
        requestsByState: {
          COMPLETED: 2,
          FAILED: 1,
          CLOSE_PENDING: 1,
          FISCALIZED: 1,
          RECONCILIATION_REQUIRED: 1,
          WRITEBACK_PENDING: 1,
          MANUAL_REVIEW_REQUIRED: 1,
        },
        confirmedReceiptCount: 4,
        reconciliationByStatus: { accepted: 5, pending: 3 },
        writebackByStatus: {
          succeeded: 3,
          in_progress: 2,
          failed: 1,
          outcome_unknown: 1,
          not_attempted: 1,
        },
      },
    }

    expect(overviewMetrics(overview)).toEqual({
      requestTotal: 18,
      confirmedInvoices: 3,
      confirmedCreditNotes: 4,
      confirmedReceipts: 7,
      receiptConfirmationRate: 39,
      completed: 6,
      failed: 2,
      uncertain: 3,
      pending: 4,
      reconciliationInvoices: 2,
      reconciliationCreditNotes: 1,
      succeededWritebacks: 5,
      failedWritebacks: 2,
      unknownWritebacks: 3,
      writebackIssues: 5,
      pendingWritebacks: 4,
      writebacksWithKnownResults: 7,
      writebackSuccessRate: 71,
      confirmedTransmission: 3,
      pendingTransmission: 4,
      unknownTransmission: 3,
    })
  })

  it('returns real zero counts for an empty cohort and a missing percentage for zero known outcomes', () => {
    const overview = mockOverview('2020-01-01T00:00:00Z', '2020-01-01T23:59:59Z')
    if (overview.availability !== 'available') throw new Error('An available fixture is required')
    expect(overviewMetrics(overview)).toMatchObject({
      requestTotal: 0,
      confirmedReceipts: 0,
      receiptConfirmationRate: null,
      failed: 0,
      unknownTransmission: 0,
      writebackIssues: 0,
      writebacksWithKnownResults: 0,
      writebackSuccessRate: null,
    })
  })

  it('does not turn contradictory evidence or an incomplete group into a zero, and uses exact states', () => {
    const overview = aggregateFixture()
    overview.metrics.invoices = {
      totalRequests: 1,
      confirmedReceiptCount: 2,
      requestsByStatus: {},
      transmissionByStatus: { TRANSMISSION_CONFIRMED: 2 },
      reconciliationByStatus: { accepted: 1 },
      writebackByStatus: { previously_failed: 1 },
    }
    expect(overviewMetrics(overview)).toMatchObject({
      confirmedInvoices: null,
      confirmedReceipts: null,
      receiptConfirmationRate: null,
      failed: null,
      pending: null,
      confirmedTransmission: null,
      reconciliationInvoices: 0,
    })
    overview.metrics.creditNotes.writebackByStatus = {
      not_attempted: overview.metrics.creditNotes.totalRequests,
    }
    expect(overviewMetrics(overview)).toMatchObject({
      failedWritebacks: 0,
      writebackSuccessRate: null,
    })
  })
})

describe('Overview dates and bounded samples', () => {
  it('does not style an open device receipt stage as a completed execution', () => {
    expect(overviewRequestTone('DEVICE_OPEN_CONFIRMED')).toBe('warn')
    expect(overviewRequestTone('RECONCILIATION_REQUIRED')).toBe('warn')
    expect(overviewRequestTone('COMPLETED')).toBe('good')
    expect(overviewRequestTone('FAILED')).toBe('bad')
  })

  it('uses Nairobi dates when an instant crosses the local date boundary', () => {
    expect(overviewDateLabel('2026-11-17T21:00:00.000Z')).toBe('2026-11-18')
    expect(overviewDateLabel('2026-11-18T20:59:59.999Z')).toBe('2026-11-18')
  })

  it('keeps each typed request once, retains the newest revision, and excludes off-range rows', () => {
    const requestId = 'request-fixture'
    const invoice = {
      ...mockInvoices[0],
      requestId,
      createdAt: '2026-10-31T21:00:00.000Z',
      updatedAt: '2026-11-02T08:00:00.000Z',
    }
    const duplicate = { ...invoice, updatedAt: '2026-11-03T08:00:00.000Z' }
    const outside = { ...invoice, requestId: 'outside', createdAt: '2026-11-18T21:00:00.000Z' }
    const creditNote = {
      ...mockCreditNotes[0],
      requestId,
      createdAt: invoice.createdAt,
      updatedAt: '2026-11-04T08:00:00.000Z',
    }
    const sample = recentOverviewRequests(
      [
        { page: 1, pageSize: 25, total: 27, items: [invoice, duplicate, outside] },
        { page: 1, pageSize: 25, total: 1, items: [creditNote] },
      ],
      { createdFrom, createdTo },
    )
    expect(sample).toEqual({ rows: [creditNote, duplicate], inconsistent: true, truncated: true })
  })

  it('samples no more than six rows and rejects unrequested page metadata', () => {
    const invoices = Array.from({ length: 25 }, (_, index) => ({
      ...mockInvoices[0],
      requestId: `request-${index}`,
      createdAt: '2026-11-03T08:00:00.000Z',
      updatedAt: `2026-11-03T08:${String(index).padStart(2, '0')}:00.000Z`,
    }))
    const sample = recentOverviewRequests(
      [
        { page: 1, pageSize: 25, total: 30, items: invoices },
        { page: 2, pageSize: 25, total: 1, items: [] },
      ],
      { createdFrom, createdTo },
    )
    expect(sample.rows).toEqual(invoices.slice(-6).reverse())
    expect(sample.inconsistent).toBe(true)
    expect(sample.truncated).toBe(true)
  })
})
