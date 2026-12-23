// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  creditNoteFailureIncident,
  deviceLevelStuckReceiptIncident,
  enrichedInvoiceFailureIncident,
  explicitNullDiagnosticEvidenceIncident,
  historicalIncidentWithoutDiagnosticEvidence,
  legacyInvoiceFailureIncident,
  uncertainCreditNoteIncident,
  uncertainInvoiceIncident,
} from './__fixtures__/phase-3a-operational-incidents.dashboard'
import { operationalIncidentsPage, type OperationalIncident } from './notification-contracts'

const detectedAt = '2026-12-02T10:00:00Z'
const stuckReceipt: OperationalIncident = {
  id: 'incident-receipt-fixture',
  type: 'stuck_receipt',
  status: 'open',
  detectedAt,
  device: 'a'.repeat(64),
  receiptOpen: true,
  delivery: { status: 'pending' },
}
const invoiceFailure: OperationalIncident = {
  id: 'incident-invoice-fixture',
  type: 'fiscalization_failed',
  status: 'resolved',
  detectedAt,
  resolvedAt: '2026-12-02T11:00:00Z',
  document: {
    type: 'invoice',
    number: 'INV-FIXTURE',
    zohoDocumentId: '9000000000000001',
    requestId: 'request-invoice-fixture',
  },
  attemptNumber: 2,
  errorCode: 'device_rejection',
  delivery: {
    status: 'failed',
    recipientCount: 3,
    sentCount: 0,
    lastAttemptAt: detectedAt,
    error: 'Fixture delivery error',
  },
}
const creditNoteFailure: OperationalIncident = {
  ...invoiceFailure,
  id: 'incident-credit-note-fixture',
  document: {
    type: 'credit_note',
    number: 'CN-FIXTURE',
    zohoDocumentId: '9000000000000002',
    requestId: 'request-credit-note-fixture',
  },
  delivery: { status: 'sent', recipientCount: 3, sentCount: 3 },
}
const page = {
  page: 1,
  pageSize: 8,
  total: 3,
  items: [stuckReceipt, invoiceFailure, creditNoteFailure],
}

beforeEach(() => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_DATA_MODE', 'api')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function mountHistory(fetcher: typeof fetch) {
  vi.stubGlobal('fetch', fetcher)
  const { OperationalIncidentHistory } = await import('./OperationalIncidentHistory')
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <OperationalIncidentHistory onNavigate={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('operational email history', () => {
  it('shows recorded stuck receipts and both failed document types, delivery status and authoritative links', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(page))
    await mountHistory(fetcher)
    const stuck = await screen.findByText('Fiscal receipt remains open')
    const stuckRecord = stuck.closest('details')!
    await userEvent.click(stuck)
    expect(within(stuckRecord).getByText('a'.repeat(64))).toBeVisible()
    expect(within(stuckRecord).queryByRole('link')).not.toBeInTheDocument()

    const invoice = screen.getByText('Invoice INV-FIXTURE')
    await userEvent.click(invoice)
    const invoiceRecord = within(invoice.closest('details')!)
    expect(invoiceRecord.getByText('Fixture delivery error')).toBeVisible()
    expect(invoiceRecord.getByRole('link', { name: 'Open invoice details' })).toHaveAttribute(
      'href',
      '/invoices?id=9000000000000001',
    )
    expect(invoiceRecord.getByRole('link', { name: 'Execution details' })).toHaveAttribute(
      'href',
      '/requests?kind=invoice&id=request-invoice-fixture',
    )
    expect(invoiceRecord.getByRole('link', { name: /Open in .*Books/ })).toHaveAttribute(
      'href',
      'https://books.zoho.com/app/941141787#/invoices/9000000000000001',
    )
    expect(invoiceRecord.getByRole('link', { name: 'View Logs' }).getAttribute('href')).toContain(
      'logRequestId=request-invoice-fixture',
    )
    const creditNote = screen.getByText('Credit note CN-FIXTURE')
    await userEvent.click(creditNote)
    expect(within(creditNote.closest('details')!).getByText(/Email sent/)).toBeVisible()
    expect(
      within(creditNote.closest('details')!).getByRole('link', { name: 'Open in Books' }),
    ).toHaveAttribute('href', 'https://books.zoho.com/app/941141787#/creditnotes/9000000000000002')
    expect(
      within(creditNote.closest('details')!).getByRole('link', {
        name: 'Open credit note details',
      }),
    ).toHaveAttribute('href', '/credit-notes?id=9000000000000002')
    expect(fetcher).toHaveBeenCalledOnce()
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      '/api/dashboard?dashboardResource=operational-incidents&page=1&pageSize=8',
    )
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe('GET')
  })

  it('shows attempt evidence, independent confidence and uncertain fiscal outcome without implying non-issuance', async () => {
    const enrichedPage = {
      page: 1,
      pageSize: 8,
      total: 2,
      items: [uncertainInvoiceIncident, creditNoteFailureIncident],
    }
    await mountHistory(
      vi.fn<typeof fetch>().mockImplementation(async () => Response.json(enrichedPage)),
    )

    const invoiceSummary = (await screen.findAllByText('Fiscalization outcome uncertain'))[0]!
    await userEvent.click(invoiceSummary)
    const record = invoiceSummary.closest('details')!
    expect(within(record).getByText('Evidence confidence')).toBeVisible()
    expect(within(record).getByText('Cause confidence')).toBeVisible()
    expect(within(record).getByText('Confirmed')).toBeVisible()
    expect(within(record).getAllByText('Unknown').length).toBeGreaterThan(0)
    expect(within(record).getByText(/issuance and non-issuance are not established/)).toBeVisible()
    expect(within(record).getByText(/do not retry an uncertain fiscalization/)).toBeVisible()
    expect(within(record).getByRole('link', { name: 'Execution details' })).toHaveAttribute(
      'href',
      '/requests?kind=invoice&id=request-fixture-1',
    )
    expect(within(record).queryByText(/PIN|VAT|HS code/i)).not.toBeInTheDocument()

    const creditNote = screen.getByText('Credit note CN-SYNTH-1')
    await userEvent.click(creditNote)
    const creditRecord = creditNote.closest('details')!
    expect(within(creditRecord).getByText('Original invoice')).toBeVisible()
    expect(within(creditRecord).getByText('INV-SYNTH-0')).toBeVisible()
    expect(within(creditRecord).getByRole('link', { name: 'Execution details' })).toHaveAttribute(
      'href',
      '/requests?kind=credit_note&id=request-cn-fixture-1',
    )
  })

  it('never presents incident, request, document, attempt, correlation or device identity as a receipt identifier', async () => {
    const invoice = {
      ...uncertainInvoiceIncident,
      id: 'INCIDENT-ID-SENTINEL-29-INVOICE',
      correlationId: 'CORRELATION-ID-SENTINEL-29-INVOICE',
      attemptNumber: 7,
      document: {
        ...uncertainInvoiceIncident.document,
        number: 'DOCUMENT-NUMBER-SENTINEL-29-INVOICE',
        requestId: 'REQUEST-ID-SENTINEL-29-INVOICE',
        zohoDocumentId: '9000000000000029',
      },
      diagnosticEvidence: {
        ...uncertainInvoiceIncident.diagnosticEvidence,
        attemptNumber: 7,
        attemptId: 'ATTEMPT-ID-SENTINEL-29-INVOICE',
      },
    }
    const creditNote = {
      ...uncertainCreditNoteIncident,
      id: 'INCIDENT-ID-SENTINEL-29-CREDIT-NOTE',
      correlationId: 'CORRELATION-ID-SENTINEL-29-CREDIT-NOTE',
      attemptNumber: 8,
      document: {
        ...uncertainCreditNoteIncident.document,
        number: 'DOCUMENT-NUMBER-SENTINEL-29-CREDIT-NOTE',
        requestId: 'REQUEST-ID-SENTINEL-29-CREDIT-NOTE',
        zohoDocumentId: '9000000000000030',
      },
      diagnosticEvidence: {
        ...uncertainCreditNoteIncident.diagnosticEvidence,
        attemptNumber: 8,
        attemptId: 'ATTEMPT-ID-SENTINEL-29-CREDIT-NOTE',
      },
    }
    const historicalWithoutEvidence = {
      ...historicalIncidentWithoutDiagnosticEvidence,
      id: 'INCIDENT-ID-SENTINEL-29-HISTORICAL',
      correlationId: 'CORRELATION-ID-SENTINEL-29-HISTORICAL',
      document: {
        ...historicalIncidentWithoutDiagnosticEvidence.document!,
        number: 'DOCUMENT-NUMBER-SENTINEL-29-HISTORICAL',
        requestId: 'REQUEST-ID-SENTINEL-29-HISTORICAL',
        zohoDocumentId: '9000000000000031',
      },
    }
    const explicitNullEvidence = {
      ...explicitNullDiagnosticEvidenceIncident,
      id: 'INCIDENT-ID-SENTINEL-29-NULL',
      correlationId: 'CORRELATION-ID-SENTINEL-29-NULL',
      document: {
        ...explicitNullDiagnosticEvidenceIncident.document!,
        number: 'DOCUMENT-NUMBER-SENTINEL-29-NULL',
        requestId: 'REQUEST-ID-SENTINEL-29-NULL',
        zohoDocumentId: '9000000000000032',
      },
    }
    const deviceIncident = {
      ...deviceLevelStuckReceiptIncident,
      id: 'INCIDENT-ID-SENTINEL-29-DEVICE',
      correlationId: 'CORRELATION-ID-SENTINEL-29-DEVICE',
      device: 'd'.repeat(64),
    }
    const cases = [
      {
        incident: invoice,
        title: 'Fiscalization outcome uncertain',
        identifiers: [
          ['Request ID', 'REQUEST-ID-SENTINEL-29-INVOICE'],
          ['Zoho document ID', '9000000000000029'],
          ['Attempt ID', 'ATTEMPT-ID-SENTINEL-29-INVOICE'],
          ['Attempt', '7'],
        ] as const,
        documentNumber: 'DOCUMENT-NUMBER-SENTINEL-29-INVOICE',
      },
      {
        incident: creditNote,
        title: 'Fiscalization outcome uncertain',
        identifiers: [
          ['Request ID', 'REQUEST-ID-SENTINEL-29-CREDIT-NOTE'],
          ['Zoho document ID', '9000000000000030'],
          ['Attempt ID', 'ATTEMPT-ID-SENTINEL-29-CREDIT-NOTE'],
          ['Attempt', '8'],
        ] as const,
        documentNumber: 'DOCUMENT-NUMBER-SENTINEL-29-CREDIT-NOTE',
      },
      {
        incident: historicalWithoutEvidence,
        title: 'Fiscalization failed',
        identifiers: [
          ['Request ID', 'REQUEST-ID-SENTINEL-29-HISTORICAL'],
          ['Zoho document ID', '9000000000000031'],
        ] as const,
        documentNumber: 'DOCUMENT-NUMBER-SENTINEL-29-HISTORICAL',
      },
      {
        incident: explicitNullEvidence,
        title: 'Fiscalization failed',
        identifiers: [
          ['Request ID', 'REQUEST-ID-SENTINEL-29-NULL'],
          ['Zoho document ID', '9000000000000032'],
        ] as const,
        documentNumber: 'DOCUMENT-NUMBER-SENTINEL-29-NULL',
      },
      {
        incident: deviceIncident,
        title: 'Fiscal receipt remains open',
        identifiers: [['Device key', 'd'.repeat(64)]] as const,
        documentNumber: undefined,
      },
    ]

    for (const { incident, title, identifiers, documentNumber } of cases) {
      cleanup()
      await mountHistory(
        vi
          .fn<typeof fetch>()
          .mockImplementation(async () =>
            Response.json({ page: 1, pageSize: 8, total: 1, items: [incident] }),
          ),
      )
      const summary = await screen.findByText(title)
      await userEvent.click(summary)
      const details = summary.closest('details')!
      const record = within(details)
      for (const [label, value] of identifiers) {
        expect(record.getByText(label).nextElementSibling).toHaveTextContent(value)
      }
      if (documentNumber) expect(details.querySelector('summary')).toHaveTextContent(documentNumber)
      expect(record.queryByText(/receipt\s*(?:id|number|identifier)/i)).not.toBeInTheDocument()
      expect(details.querySelector('[data-receipt-id]')).toBeNull()
    }
  })

  it('keeps incident identity and status when optional evidence is unavailable', async () => {
    const legacyPage = {
      page: 1,
      pageSize: 8,
      total: 2,
      items: [legacyInvoiceFailureIncident, historicalIncidentWithoutDiagnosticEvidence],
    }
    await mountHistory(
      vi.fn<typeof fetch>().mockImplementation(async () => Response.json(legacyPage)),
    )
    const title = (await screen.findAllByText('Fiscalization failed'))[0]!
    await userEvent.click(title)
    expect(title.closest('details')).toHaveTextContent('Technical detail is unavailable')
    expect(title.closest('details')).toHaveTextContent('request-fixture-1')
  })

  it('preserves zero result codes and keeps email delivery separate from fiscal outcome', async () => {
    const withZeroResult = {
      ...enrichedInvoiceFailureIncident,
      diagnosticEvidence: {
        ...enrichedInvoiceFailureIncident.diagnosticEvidence,
        deviceResultCode: 0,
        fiscalOutcome: 'confirmed',
        reconciliationState: 'not_required',
        writebackState: 'failed',
      },
      delivery: { status: 'failed', error: 'Fixture email delivery issue' },
    }
    await mountHistory(
      vi
        .fn<typeof fetch>()
        .mockImplementation(async () =>
          Response.json({ page: 1, pageSize: 8, total: 1, items: [withZeroResult] }),
        ),
    )
    const title = await screen.findByText('Fiscalization attempt failed')
    await userEvent.click(title)
    const record = title.closest('details')!
    expect(within(record).getByText('0')).toBeVisible()
    expect(within(record).getAllByText('Confirmed').length).toBeGreaterThan(0)
    expect(within(record).getAllByText('Failed').length).toBeGreaterThan(0)
    expect(within(record).getByRole('heading', { name: 'Email notification' })).toBeVisible()
    expect(within(record).getByText('Fixture email delivery issue')).toBeVisible()
  })

  it('renders uncertain credit notes, suspected causes, required reconciliation and ambiguous result code 40', async () => {
    const uncertainCreditNoteWithAmbiguousResult = {
      ...uncertainCreditNoteIncident,
      diagnosticEvidence: {
        ...uncertainCreditNoteIncident.diagnosticEvidence,
        evidenceConfidence: 'CONFIRMED' as const,
        causeConfidence: 'SUSPECTED' as const,
        deviceResultCode: 40,
        fiscalOutcome: 'uncertain' as const,
        reconciliationState: 'required' as const,
        writebackState: 'failed' as const,
      },
    }
    await mountHistory(
      vi.fn<typeof fetch>().mockImplementation(async () =>
        Response.json({
          page: 1,
          pageSize: 8,
          total: 2,
          items: [uncertainCreditNoteWithAmbiguousResult, creditNoteFailureIncident],
        }),
      ),
    )
    const summary = await screen.findByText('Fiscalization outcome uncertain')
    await userEvent.click(summary)
    const record = summary.closest('details')!
    expect(record).toHaveTextContent('CN-SYNTH-1')
    expect(within(record).getByText('Evidence confidence').nextElementSibling).toHaveTextContent(
      'Confirmed',
    )
    expect(within(record).getByText('Cause confidence').nextElementSibling).toHaveTextContent(
      'Suspected',
    )
    expect(within(record).getByText('40')).toBeVisible()
    expect(within(record).getByText('Reconciliation').nextElementSibling).toHaveTextContent(
      'Required',
    )
    expect(within(record).getByText('Zoho writeback').nextElementSibling).toHaveTextContent(
      'Failed',
    )
    expect(within(record).getByText(/issuance and non-issuance are not established/)).toBeVisible()
    expect(within(record).queryByText(/PIN|VAT|HS code/i)).not.toBeInTheDocument()
    expect(
      within(record).queryByRole('button', { name: /retry|reconcile|writeback|cancel/i }),
    ).not.toBeInTheDocument()

    const failedCreditNoteSummary = screen.getByText('Fiscalization attempt failed')
    await userEvent.click(failedCreditNoteSummary)
    const failedCreditNote = failedCreditNoteSummary.closest('details')!
    expect(within(failedCreditNote).getByText('Original invoice')).toBeVisible()
    expect(within(failedCreditNote).getByText('INV-SYNTH-0')).toBeVisible()
  })

  it('shows initial loading until the controlled response succeeds and does not refetch on focus', async () => {
    let resolveResponse!: (response: Response) => void
    const pending = new Promise<Response>((resolve) => {
      resolveResponse = resolve
    })
    const fetcher = vi.fn<typeof fetch>().mockReturnValue(pending)
    await mountHistory(fetcher)
    expect(screen.getByRole('status')).toHaveTextContent('Loading operational incidents')
    expect(screen.queryByText('No incidents recorded on this page.')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    resolveResponse(Response.json(page))
    expect(await screen.findByText('Fiscal receipt remains open')).toBeVisible()
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('shows an error after a controlled initial request fails without showing an empty state first', async () => {
    let rejectResponse!: (error: Error) => void
    const pending = new Promise<Response>((_resolve, reject) => {
      rejectResponse = reject
    })
    await mountHistory(vi.fn<typeof fetch>().mockReturnValue(pending))
    expect(screen.getByRole('status')).toHaveTextContent('Loading operational incidents')
    expect(screen.queryByText('No incidents recorded on this page.')).not.toBeInTheDocument()
    rejectResponse(new Error('synthetic incident response unavailable'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Operational incidents could not be loaded',
    )
  })

  it('loads history pages on demand and distinguishes unavailable capability from empty history', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async () => Response.json({ ...page, total: 16 }))
      .mockImplementationOnce(async () =>
        Response.json({ error: { code: 'OPERATIONAL_INCIDENTS_UNAVAILABLE' } }, { status: 503 }),
      )
    await mountHistory(fetcher)
    await userEvent.click(await screen.findByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Operational incidents are unavailable.')).toBeVisible()
    expect(fetcher.mock.calls[1]?.[0]).toContain('page=2')
  })

  it('handles disabled history independently from mock data and prompts refresh on read errors', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async () => Response.json({}, { status: 500 }))
      .mockImplementationOnce(async () => Response.json({ ...page, total: 0, items: [] }))
    await mountHistory(fetcher)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Operational incidents could not be loaded',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() =>
      expect(screen.getByText('No incidents recorded on this page.')).toBeVisible(),
    )
  })

  it('reads email incidents only after the existing signed-in notification bell opens', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      if (String(input).includes('operational-incidents')) return Response.json(page)
      return Response.json({ page: 1, pageSize: 8, total: 0, items: [] })
    })
    vi.stubGlobal('fetch', fetcher)
    const { NotificationCenter } = await import('@/components/layout/NotificationCenter')
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <NotificationCenter isDemo={false} allowApiRead />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await waitFor(() => expect(fetcher).toHaveBeenCalled())
    expect(
      fetcher.mock.calls.every(([url]) => !String(url).includes('operational-incidents')),
    ).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Notifications' }))
    const dialog = await screen.findByRole('dialog', { name: 'Operational notifications' })
    expect(await within(dialog).findByText('Fiscal receipt remains open')).toBeVisible()
    expect(within(dialog).getByText('No open manual-review cases')).toBeVisible()
  })

  it('rejects duplicate incidents and recipient addresses while retaining distinct attempts', () => {
    expect(
      operationalIncidentsPage.safeParse({ ...page, items: [invoiceFailure, invoiceFailure] })
        .success,
    ).toBe(false)
    expect(
      operationalIncidentsPage.safeParse({
        ...page,
        items: [
          invoiceFailure,
          { ...invoiceFailure, id: 'invoice-next-attempt', attemptNumber: 3 },
        ],
      }).success,
    ).toBe(true)
    expect(
      operationalIncidentsPage.safeParse({
        ...page,
        items: [
          {
            ...invoiceFailure,
            delivery: { ...invoiceFailure.delivery, recipients: ['private@example.test'] },
          },
        ],
      }).success,
    ).toBe(false)
  })
})
