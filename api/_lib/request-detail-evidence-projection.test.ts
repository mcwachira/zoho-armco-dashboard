import { describe, expect, it } from 'vitest'
import {
  dashboardCreditNoteDetailBrowserSchema,
  dashboardCreditNoteDetailSchema,
  dashboardCreditNotePageBrowserSchema,
  dashboardInvoiceDetailBrowserSchema,
  dashboardInvoiceDetailSchema,
  dashboardInvoicePageBrowserSchema,
} from '../../src/features/api/schemas.js'
import { phase2bWireFixtures as wire } from '../../src/features/api/__fixtures__/phase-2b-dashboard-diagnostics.js'
import { mockCreditNotes, mockInvoices } from '../../src/features/api/mock-api-fixtures.js'
import {
  projectCreditNoteRequestDetail,
  projectCreditNoteListPage,
  projectInvoiceRequestDetail,
  projectInvoiceListPage,
} from './request-detail-evidence-projection.js'

describe('request detail evidence projection against production-compatible shapes', () => {
  it('accepts a nullable invoice snapshot line description before strict browser projection', () => {
    const upstream = structuredClone(wire.legacyInvoiceDetail)
    const snapshot = upstream.request.snapshot
    if (!('invoice' in snapshot)) throw new Error('Expected source invoice snapshot fixture')
    const line = snapshot.invoice.lines[0] as { description: string | null }
    line.description = null

    const validated = dashboardInvoiceDetailSchema.parse(upstream)
    const browser = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(validated),
    )
    expect(browser.request.attempts).toEqual(upstream.request.attempts)
  })

  it('does not show legacy transmission pending for invoice details without attempts or receipt', () => {
    const upstream = structuredClone(wire.legacyInvoiceDetail)
    upstream.request.attemptCount = 0
    upstream.request.attempts = []
    upstream.request.confirmedReceiptEvidence = false
    upstream.request.transmissionStatus = 'TRANSMISSION_PENDING'

    const browser = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(upstream)),
    )
    expect(browser.request.transmissionStatus).toBeNull()
  })

  it('preserves transmission status when attempts or confirmed receipt evidence exist', () => {
    const withAttempt = structuredClone(wire.invoiceAttemptDiagnostic)
    withAttempt.request.transmissionStatus = 'TRANSMISSION_PENDING'
    const attempted = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(withAttempt)),
    )
    expect(attempted.request.transmissionStatus).toBe('TRANSMISSION_PENDING')

    const confirmed = structuredClone(wire.successfulExecutionAfterEarlierFailure)
    confirmed.request.attemptCount = 0
    confirmed.request.confirmedReceiptEvidence = true
    confirmed.request.transmissionStatus = 'TRANSMISSION_CONFIRMED'
    const receipt = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(confirmed)),
    )
    expect(receipt.request.transmissionStatus).toBe('TRANSMISSION_CONFIRMED')
  })

  it('preserves observed reconciliation and writeback diagnostic states', () => {
    const invoice = structuredClone(wire.invoiceRequestDiagnostic)
    invoice.request.failureDiagnostic = {
      ...invoice.request.failureDiagnostic!,
      reconciliationState: 'NOT_REQUIRED',
      writebackState: 'NOT_STARTED',
    }
    const safeInvoice = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(invoice)),
    )
    expect(safeInvoice.request.failureDiagnostic).toMatchObject({
      reconciliationState: 'NOT_REQUIRED',
      writebackState: 'NOT_STARTED',
    })

    const creditNote = structuredClone(wire.creditNoteRequestDiagnostic)
    creditNote.request.failureDiagnostic = {
      ...creditNote.request.failureDiagnostic!,
      reconciliationState: 'CONFLICT',
      writebackState: 'SUCCEEDED',
    }
    const safeCreditNote = dashboardCreditNoteDetailBrowserSchema.parse(
      projectCreditNoteRequestDetail(dashboardCreditNoteDetailSchema.parse(creditNote)),
    )
    expect(safeCreditNote.request.failureDiagnostic).toMatchObject({
      reconciliationState: 'CONFLICT',
      writebackState: 'SUCCEEDED',
    })
  })

  it('preserves the stable pre-execution code and only bounded sanitized blocker text', () => {
    const upstream = structuredClone(wire.legacyInvoiceDetail)
    upstream.request.attemptCount = 0
    upstream.request.attempts = []
    upstream.request.confirmedReceiptEvidence = false
    upstream.request.transmissionStatus = 'TRANSMISSION_PENDING'
    upstream.request.fiscalizationStatus = 'Failed'
    const blockerMessage = 'Synthetic bounded Middleware plan diagnostic text.'
    upstream.request.lastError = {
      code: 'PRE_EXECUTION_BLOCKED',
      message: blockerMessage,
    }

    const browser = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(upstream)),
    )
    expect(browser.request.lastError).toEqual({
      code: 'pre_execution_blocked',
      message: blockerMessage,
    })
    expect(browser.request.attemptCount).toBe(0)
    expect(browser.request.transmissionStatus).toBeNull()

    upstream.request.lastError.message = 'PRE_EXECUTION_BLOCKED Bearer synthetic-secret'
    const unsafe = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(upstream)),
    )
    expect(unsafe.request.lastError).toEqual({ code: 'pre_execution_blocked', message: null })
  })

  it('preserves updated Middleware null transmission status for both document types', () => {
    const invoice = structuredClone(wire.legacyInvoiceDetail)
    invoice.request.attemptCount = 0
    invoice.request.attempts = []
    invoice.request.transmissionStatus = null
    expect(
      dashboardInvoiceDetailBrowserSchema.parse(
        projectInvoiceRequestDetail(dashboardInvoiceDetailSchema.parse(invoice)),
      ).request.transmissionStatus,
    ).toBeNull()

    const creditNote = structuredClone(wire.creditNoteRequestDiagnostic)
    creditNote.request.transmissionStatus = null
    expect(
      dashboardCreditNoteDetailBrowserSchema.parse(
        projectCreditNoteRequestDetail(dashboardCreditNoteDetailSchema.parse(creditNote)),
      ).request.transmissionStatus,
    ).toBeNull()
  })

  it('normalizes legacy pending transmission in zero-attempt invoice and credit-note lists', () => {
    const invoicePage = projectInvoiceListPage({
      page: 1,
      pageSize: 1,
      total: 1,
      items: [
        {
          ...mockInvoices[0],
          attemptCount: 0,
          confirmedReceiptEvidence: false,
          transmissionStatus: 'TRANSMISSION_PENDING',
        },
      ],
    })
    expect(dashboardInvoicePageBrowserSchema.parse(invoicePage).items[0]?.transmissionStatus).toBe(
      null,
    )

    const creditNotePage = projectCreditNoteListPage({
      page: 1,
      pageSize: 1,
      total: 1,
      items: [
        {
          ...mockCreditNotes[0],
          attemptCount: 0,
          confirmedReceiptEvidence: false,
          transmissionStatus: 'TRANSMISSION_PENDING',
        },
      ],
    })
    expect(
      dashboardCreditNotePageBrowserSchema.parse(creditNotePage).items[0]?.transmissionStatus,
    ).toBeNull()
  })
})
