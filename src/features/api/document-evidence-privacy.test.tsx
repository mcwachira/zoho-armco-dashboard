// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { apiQueryKeys } from './queryKeys'
import { phase2bWireFixtures as wire } from './__fixtures__/phase-2b-dashboard-diagnostics'
import {
  projectCreditNoteRequestDetail,
  projectInvoiceRequestDetail,
} from '../../../api/_lib/request-detail-evidence-projection'
import { projectDocumentDetailEvidence } from '../../../api/_lib/document-evidence-projection'
import { documentDetailSchema, documentDetailUpstreamSchema } from './document-contracts'
import {
  dashboardCreditNoteDetailBrowserSchema,
  dashboardInvoiceDetailBrowserSchema,
} from './schemas'

vi.mock('@/lib/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'viewer' } }) }))

const documentId = 'zoho-invoice-privacy-fixture'
const receiptNumber = '0110162170000105405'
const receiptUrl = `https://itax.kra.go.ke/receipt?invoiceNo=${receiptNumber}`
const sentinels = [
  'Bearer SYNTHETIC_ACCESS_TOKEN_7a4fc6c7',
  'SYNTHETIC_RANDOM_PASSWORD_b8f5e0c0a91f',
  'SYNTHETIC_OAUTH_REFRESH_SECRET_without_prefix_2e417d9c',
  'SYNTHETIC_DEVICE_PIN_839174',
  'SYNTHETIC_CONNECTION_STRING_user%3Apass%40host_51d4',
  'SYNTHETIC_UNKNOWN_PROVIDER_SECRET_7ad20b9e',
]

const safeDetailResponse = {
  documentType: 'invoice',
  zohoDocumentId: documentId,
  document: { invoice_id: documentId, invoice_number: 'INV-PRIVACY-001', status: 'sent' },
  fiscalizationRequest: {
    requestId: 'request-privacy-fixture',
    status: 'Failed',
    executionStatus: 'Failed',
    receiptConfirmed: false,
    writebackStatus: 'failed',
    cuReceiptNumber: receiptNumber,
    kraQrUrl: receiptUrl,
    fiscalizedAt: '2026-12-18T08:00:00.000Z',
    commandSequence: [{ command: 'SellPLUfromExtDB' }],
    attempts: [
      {
        attemptNumber: 1,
        status: 'Failed',
        startedAt: '2026-12-18T07:59:00.000Z',
        completedAt: '2026-12-18T08:00:00.000Z',
        commandSequence: [{ command: 'CloseReceipt' }],
      },
    ],
    reconciliation: {
      status: 'MATCH',
      cuReceiptNumber: receiptNumber,
      invoiceNo: receiptNumber,
      kraUrl: receiptUrl,
      reason: 'Source reconciliation explanation omitted from this response.',
    },
  },
}

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('browser document evidence privacy boundary', () => {
  it('shows separate recorded pre-execution plan diagnostics from the request supplement above source details', async () => {
    const message =
      'Fiscalization was blocked before device contact. Blockers: execution_plan_unavailable. Plan diagnostics: invoice.lines[0].vatClass: Zoho line tax metadata is unsupported or does not establish a device-supported Kenyan VAT treatment.; invoice.customerHsCode: Customer requires a KRA HS code for its VAT treatment.. No device attempt was created.'
    const baseRequest = wire.invoiceRequestDiagnostic.request
    const request = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail({
        request: {
          ...baseRequest,
          fiscalizationStatus: 'Failed',
          transmissionStatus: null,
          attemptCount: 0,
          confirmedReceiptEvidence: false,
          receiptNumber: null,
          qrCode: null,
          fiscalizedAt: null,
          lastError: { code: 'pre_execution_blocked', message },
          failureDiagnostic: {
            category: 'tax_configuration',
            evidenceConfidence: 'CONFIRMED',
            causeConfidence: 'UNKNOWN',
            summary: 'Fiscalization was blocked before device contact.',
            observedFailure: 'execution_plan_unavailable',
            explanation: 'The execution plan could not be created.',
            guidance: 'Review the recorded tax and customer evidence in Zoho Books.',
            fiscalOutcome: 'not_confirmed',
            evidence: { stage: 'PRE_EXECUTION_BLOCKED' },
          },
        },
      }),
    ).request
    const data = documentDetailSchema.parse({
      documentType: 'invoice',
      zohoDocumentId: request.zohoDocumentId,
      document: {
        invoice_id: request.zohoDocumentId,
        invoice_number: 'INV-PRODUCTION-SHAPE',
        customer_name: 'Synthetic customer',
        date: '2026-12-22',
        status: 'sent',
        line_items: [{ name: 'TRANSPORT CHARGES', quantity: '1', rate: '517.22552' }],
      },
      fiscalizationRequest: {
        requestId: request.requestId,
        status: 'Failed',
        executionStatus: 'Failed',
        errorCategory: 'PRE_EXECUTION_BLOCKED',
        errorDetails: message,
        attemptCount: 0,
        attempts: [],
        receiptConfirmed: false,
        writebackStatus: 'not_attempted',
      },
    })
    const { DocumentDetailView } = await import('./DocumentDetailView')
    render(
      <MemoryRouter>
        <DocumentDetailView
          data={data}
          kind="invoice"
          showBooksLink={false}
          fiscalizationRequestSupplement={{ status: 'available', request, error: null }}
        />
      </MemoryRouter>,
    )

    const heading = screen.getByRole('heading', { name: 'FISCALIZATION BLOCKED' })
    expect(heading).toBeVisible()
    expect(screen.getAllByText('execution_plan_unavailable')).toHaveLength(1)
    const planDetails = screen.getByText('Recorded plan diagnostics').parentElement
    expect(planDetails).toHaveTextContent('invoice.lines[0].vatClass:')
    expect(planDetails).toHaveTextContent('invoice.customerHsCode:')
    expect(screen.getByText('TRANSPORT CHARGES')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Line items table' })).getByText('Line 1'),
    ).toBeInTheDocument()
    expect(
      heading.compareDocumentPosition(screen.getByRole('region', { name: 'Line items table' })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.queryByText(/Current source line confirms historical/)).toBeNull()
  })

  it('retains source document details when the request supplement is unavailable', async () => {
    const data = documentDetailSchema.parse({
      documentType: 'credit_note',
      zohoDocumentId: 'zoho-credit-note-partial-fixture',
      document: {
        creditnote_id: 'zoho-credit-note-partial-fixture',
        creditnote_number: 'CN-PARTIAL',
        customer_name: 'Synthetic customer',
        status: 'open',
      },
      fiscalizationRequest: {
        requestId: 'request-credit-note-partial-fixture',
        status: 'Failed',
        executionStatus: 'Failed',
        errorCategory: 'device_rejection_40',
        errorDetails: 'ZFPLabServer command failed with result code 40.',
        attemptCount: 1,
        attempts: [],
      },
    })
    const { DocumentDetailView } = await import('./DocumentDetailView')
    render(
      <MemoryRouter>
        <DocumentDetailView
          data={data}
          kind="credit_note"
          showBooksLink={false}
          fiscalizationRequestSupplement={{
            status: 'unavailable',
            request: null,
            error: new Error('Request detail unavailable.'),
          }}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'CN-PARTIAL' })).toBeInTheDocument()
    expect(screen.getAllByText('Synthetic customer')).toHaveLength(2)
    expect(screen.getByText(/Request-level diagnostic details are unavailable/)).toBeVisible()
    expect(
      screen.getAllByText('ZFPLabServer command failed with result code 40.').length,
    ).toBeGreaterThan(0)
  })

  it('shows the safe request-level lastError when no structured diagnostic repeats it', async () => {
    const message =
      'ZFPLabServer may have processed the fiscal mutation; response outcome is uncertain (ZFPLabServer rejection 35).'
    const request = dashboardInvoiceDetailBrowserSchema.parse(
      projectInvoiceRequestDetail({
        request: {
          ...wire.legacyInvoiceDetail.request,
          fiscalizationStatus: 'OutcomeUnknown',
          transmissionStatus: null,
          attemptCount: 1,
          lastError: { code: 'device_rejection_35', message },
          failureDiagnostic: null,
        },
      }),
    ).request
    const data = documentDetailSchema.parse({
      documentType: 'invoice',
      zohoDocumentId: request.zohoDocumentId,
      document: {
        invoice_id: request.zohoDocumentId,
        invoice_number: 'INV-UNCERTAIN-FALLBACK',
        status: 'sent',
      },
      fiscalizationRequest: {
        requestId: request.requestId,
        status: 'OutcomeUnknown',
        executionStatus: 'OutcomeUnknown',
        outcomeUnknownReason: message,
        attemptCount: 1,
        attempts: [],
      },
    })
    const { DocumentDetailView } = await import('./DocumentDetailView')
    render(
      <MemoryRouter>
        <DocumentDetailView
          data={data}
          kind="invoice"
          showBooksLink={false}
          fiscalizationRequestSupplement={{ status: 'available', request, error: null }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'FISCALIZATION OUTCOME UNKNOWN' })).toBeVisible()
    expect(within(screen.getByRole('alert')).getByText(message)).toBeVisible()
    expect(screen.getByText('device_rejection_35')).toBeVisible()
  })

  it('merges matching request attempt evidence and exposes ordered credit-note device commands', async () => {
    const request = dashboardCreditNoteDetailBrowserSchema.parse(
      projectCreditNoteRequestDetail({
        request: {
          ...wire.legacyCreditNoteDetail.request,
          fiscalizationStatus: 'RECONCILIATION_REQUIRED',
          attemptCount: 1,
          lastError: {
            code: 'device_rejection_40',
            message: 'ZFPLabServer command failed with result code 40.',
          },
          failureDiagnostic: null,
          attempts: [
            {
              attemptNumber: 1,
              stage: 'CREDIT_NOTE_LINE',
              status: 'failed',
              startedAt: '2026-12-21T12:04:53.982Z',
              completedAt: '2026-12-21T12:04:55.467Z',
              errorCategory: 'device_rejection_40',
              errorDetails: 'ZFPLabServer command failed with result code 40.',
              deviceEvidence: [
                {
                  command: 'OpenCreditNoteWithFreeCustomerData',
                  commandName: 'OpenCreditNoteWithFreeCustomerData',
                  outcome: 'accepted',
                  stage: 'CREDIT_NOTE_OPEN',
                },
                {
                  command: 'SellPLUfromExtDB',
                  commandName: 'SellPLUfromExtDB',
                  outcome: 'rejected',
                  stage: 'CREDIT_NOTE_LINE',
                  resultCode: 40,
                  arguments: {
                    NamePLU: 'TRANSPORT CHARGES',
                    LineNumber: 2,
                    Price: 600,
                    Quantity: 1,
                    MeasureUnit: 'EA',
                    OptionVATClass: 'A',
                    VATGrRate: 16,
                  },
                  error: {
                    resultCode: 40,
                    STE1: '30',
                    STE2: '3E',
                    FPLibErrorCode: '0E',
                    message: 'ZFPLabServer command failed with result code 40.',
                  },
                },
              ],
            },
          ],
        },
      }),
    ).request
    const data = documentDetailSchema.parse({
      documentType: 'credit_note',
      zohoDocumentId: request.zohoDocumentId,
      document: {
        creditnote_id: request.zohoDocumentId,
        creditnote_number: 'CN-EXECUTION-HISTORY',
        status: 'open',
      },
      fiscalizationRequest: {
        requestId: request.requestId,
        status: 'RECONCILIATION_REQUIRED',
        reconciliationStatus: 'PENDING',
        writebackStatus: 'not_attempted',
        errorCategory: 'device_rejection_40',
        errorDetails: 'ZFPLabServer command failed with result code 40.',
        attemptCount: 1,
        attempts: [
          {
            attemptNumber: 1,
            stage: 'CREDIT_NOTE_LINE',
            status: 'failed',
            startedAt: '2026-12-21T12:04:53.982Z',
            completedAt: '2026-12-21T12:04:55.467Z',
            errorCategory: 'device_rejection_40',
            errorDetails: 'ZFPLabServer command failed with result code 40.',
          },
        ],
      },
    })
    const { DocumentDetailView } = await import('./DocumentDetailView')
    render(
      <MemoryRouter>
        <DocumentDetailView
          data={data}
          kind="credit_note"
          showBooksLink={false}
          fiscalizationRequestSupplement={{ status: 'available', request, error: null }}
        />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByText('Show 1 recorded attempts'))
    const history = screen.getByRole('region', { name: 'Attempt history table' })
    expect(within(history).getAllByRole('row')).toHaveLength(2)
    await userEvent.click(within(history).getByText('Show 2 recorded device commands'))
    const commands = screen.getByRole('list')
    expect(within(commands).getAllByRole('listitem')).toHaveLength(2)
    expect(within(commands).getByText('OpenCreditNoteWithFreeCustomerData')).toBeVisible()
    expect(within(commands).getByText('SellPLUfromExtDB')).toBeVisible()
    expect(within(commands).getByText('TRANSPORT CHARGES')).toBeVisible()
    expect(within(commands).getByText('2')).toBeVisible()
    expect(within(commands).getByText('600')).toBeVisible()
    expect(within(commands).getByText('40')).toBeVisible()
    expect(within(commands).getByText('30')).toBeVisible()
    expect(within(commands).getByText('3E')).toBeVisible()
    expect(within(commands).getByText('0E')).toBeVisible()
  })

  it.each([
    ['invoice', 'INV-SYNTHETIC-STATUS', 'invoice_id', 'invoice_number'],
    ['credit_note', 'CN-SYNTHETIC-STATUS', 'creditnote_id', 'creditnote_number'],
  ] as const)(
    'places the recorded %s fiscalization failure reason immediately below the document title',
    async (kind, number, idField, numberField) => {
      const data = documentDetailSchema.parse({
        documentType: kind,
        zohoDocumentId: `zoho-${kind}-status-fixture`,
        document: {
          [idField]: `zoho-${kind}-status-fixture`,
          [numberField]: number,
          status: 'sent',
          customer_name: 'Synthetic customer',
        },
        fiscalizationRequest: {
          requestId: `request-${kind}-status-fixture`,
          status: 'Failed',
          executionStatus: 'Failed',
          attemptCount: 1,
          errorCategory: 'device_rejection_40',
          errorDetails: 'ZFPLabServer command failed with result code 40.',
          attempts: [
            {
              attemptNumber: 1,
              status: 'failed',
              startedAt: '2026-12-21T12:04:53.982Z',
              completedAt: '2026-12-21T12:04:55.467Z',
              errorCategory: 'device_rejection_40',
              errorDetails: 'ZFPLabServer command failed with result code 40.',
            },
          ],
        },
      })
      const { DocumentDetailView } = await import('./DocumentDetailView')
      const view = render(
        <MemoryRouter>
          <DocumentDetailView data={data} kind={kind} showBooksLink={false} />
        </MemoryRouter>,
      )
      const title = screen.getByRole('heading', { name: number })
      const failure = screen.getByRole('heading', { name: 'FISCALIZATION FAILED' })
      expect(title.compareDocumentPosition(failure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(failure).toHaveClass('failure-diagnostic-prominent__title')
      expect(
        screen.getAllByText('ZFPLabServer command failed with result code 40.').length,
      ).toBeGreaterThan(0)
      expect(view.container.textContent).toContain('device_rejection_40')
    },
  )

  it('explains pending and unknown document states without presenting them as failures', async () => {
    const { DocumentDetailView } = await import('./DocumentDetailView')
    const pending = documentDetailSchema.parse({
      documentType: 'invoice',
      zohoDocumentId: 'zoho-invoice-pending-fixture',
      document: { invoice_id: 'zoho-invoice-pending-fixture', invoice_number: 'INV-PENDING' },
      fiscalizationRequest: {
        requestId: 'request-invoice-pending-fixture',
        status: 'Pending',
        executionStatus: 'Pending',
        attemptCount: 0,
        attempts: [],
      },
    })
    const pendingView = render(
      <MemoryRouter>
        <DocumentDetailView data={pending} kind="invoice" showBooksLink={false} />
      </MemoryRouter>,
    )
    expect(
      screen.getByText(
        'Fiscalization is pending. No execution attempt or failure reason has been recorded.',
      ),
    ).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'FISCALIZATION FAILED' })).toBeNull()
    pendingView.unmount()

    const unknown = documentDetailSchema.parse({
      documentType: 'credit_note',
      zohoDocumentId: 'zoho-credit-note-unknown-fixture',
      document: {
        creditnote_id: 'zoho-credit-note-unknown-fixture',
        creditnote_number: 'CN-UNKNOWN',
      },
      fiscalizationRequest: {
        requestId: 'request-credit-note-unknown-fixture',
        status: 'OutcomeUnknown',
        executionStatus: 'OutcomeUnknown',
        attemptCount: 1,
        outcomeUnknownReason: 'The physical outcome is not established by this response.',
      },
    })
    render(
      <MemoryRouter>
        <DocumentDetailView data={unknown} kind="credit_note" showBooksLink={false} />
      </MemoryRouter>,
    )
    expect(
      screen.getByText(
        'Fiscalization outcome is unknown. Review the available execution evidence.',
      ),
    ).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'FISCALIZATION FAILED' })).toBeNull()
  })

  it('renders CN031375-style evidence and the complete expandable attempt history', async () => {
    const stages = [
      'CREDIT_NOTE_OUTCOME_UNCERTAIN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_OUTCOME_UNCERTAIN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_OUTCOME_UNCERTAIN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
      'CREDIT_NOTE_OUTCOME_UNCERTAIN',
      'CREDIT_NOTE_OUTCOME_UNCERTAIN',
      'CREDIT_NOTE_OUTCOME_UNCERTAIN',
    ]
    const attemptTimes = [
      ['2026-12-21T12:04:53.982Z', '2026-12-21T12:04:55.467Z'],
      ['2026-12-21T12:05:14.132Z', '2026-12-21T12:05:14.185Z'],
      ['2026-12-21T12:06:07.683Z', '2026-12-21T12:06:07.736Z'],
      ['2026-12-21T12:07:47.539Z', '2026-12-21T12:07:47.585Z'],
      ['2026-12-21T12:47:52.477Z', '2026-12-21T12:47:53.976Z'],
      ['2026-12-21T12:48:09.677Z', '2026-12-21T12:48:09.730Z'],
      ['2026-12-21T12:50:34.768Z', '2026-12-21T12:50:36.285Z'],
      ['2026-12-21T12:50:52.868Z', '2026-12-21T12:50:52.918Z'],
      ['2026-12-21T12:52:04.640Z', '2026-12-21T12:52:04.696Z'],
      ['2026-12-21T12:53:02.434Z', '2026-12-21T12:53:02.488Z'],
      ['2026-12-21T12:58:59.598Z', '2026-12-21T12:59:01.107Z'],
      ['2026-12-21T13:07:02.166Z', '2026-12-21T13:07:03.670Z'],
      ['2026-12-21T13:10:39.715Z', '2026-12-21T13:10:41.243Z'],
    ]
    const attempts = stages.map((stage, index) => ({
      attemptNumber: index + 1,
      stage,
      status: 'failed',
      startedAt: attemptTimes[index]![0],
      completedAt: attemptTimes[index]![1],
      errorCategory: 'device_rejection_40',
      errorDetails: 'ZFPLabServer command failed with result code 40.',
    }))
    const upstream = documentDetailUpstreamSchema.parse({
      documentType: 'credit_note',
      zohoDocumentId: 'credit-note-synthetic-031375',
      document: {
        creditnote_id: 'credit-note-synthetic-031375',
        creditnote_number: 'CN-SYNTHETIC-031375',
        invoice_id: 'invoice-synthetic-12950',
        invoice_number: 'N-SYNTHETIC-12950',
        date: '2026-12-21',
        currency_code: 'KES',
        total_credits_used: 12,
        line_items: [
          {
            line_item_id: 'line-synthetic-1',
            item_id: 'item-synthetic-1',
            name: 'Synthetic service',
            description: 'Synthetic line description',
            quantity: '1',
            rate: '7754.3103',
            item_total: '7754.31',
            tax_name: 'VAT',
            tax_percentage: '16',
          },
        ],
      },
      fiscalizationRequest: {
        requestId: 'credit-note-request-synthetic-031375',
        status: 'RECONCILIATION_REQUIRED',
        reconciliationStatus: 'PENDING',
        writebackStatus: 'NOT_STARTED',
        errorCategory: 'device_rejection_40',
        errorDetails: 'ZFPLabServer command failed with result code 40.',
        capabilityBlockers: [],
        manualReview: null,
        originalInvoice: {
          zohoInvoiceId: 'invoice-synthetic-12950',
          invoiceNumber: 'N-SYNTHETIC-12950',
          cuReceiptNumber: '0110162170000105405',
        },
        receiptNumber: null,
        qrCode: null,
        fiscalizedAt: null,
        attemptCount: 13,
        attempts,
      },
    })
    const data = documentDetailSchema.parse(projectDocumentDetailEvidence(upstream))
    const { DocumentDetailView } = await import('./DocumentDetailView')
    render(
      <MemoryRouter>
        <DocumentDetailView data={data} kind="credit_note" showBooksLink={false} />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: 'FISCALIZATION REQUIRES RECONCILIATION' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Fiscalization requires reconciliation. Review receipt and attempt evidence before taking further action.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText('ZFPLabServer command failed with result code 40.').length,
    ).toBeGreaterThan(0)
    expect(screen.getByText('0110162170000105405')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Open original invoice N-SYNTHETIC-12950' }),
    ).toHaveAttribute('href', '/invoices?id=invoice-synthetic-12950')
    expect(screen.getByText('Synthetic line description')).toBeInTheDocument()
    expect(screen.getByText('Credits used')).toBeInTheDocument()

    await userEvent.click(screen.getByText('Show 13 recorded attempts'))
    const history = screen.getByRole('region', { name: 'Attempt history table' })
    expect(within(history).getAllByRole('row')).toHaveLength(14)
    expect(within(history).getAllByText('failed')).toHaveLength(13)
    expect(within(history).getAllByText('Credit-note outcome uncertain')).toHaveLength(6)
    expect(
      within(history).getAllByText('Credit note rejected before receipt opening'),
    ).toHaveLength(7)
    expect(within(history).getAllByText('device_rejection_40')).toHaveLength(13)
    expect(
      within(history).getAllByText('ZFPLabServer command failed with result code 40.'),
    ).toHaveLength(13)
  })

  it('keeps BFF-projected detail safe through the real browser query, cache, and expandable DOM', async () => {
    const bytes = JSON.stringify(safeDetailResponse)
    for (const sentinel of sentinels) expect(bytes).not.toContain(sentinel)

    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_DATA_MODE', 'api')
    const fetch = vi.fn().mockResolvedValue(Response.json(safeDetailResponse))
    vi.stubGlobal('fetch', fetch)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { DocumentDetailView } = await import('./DocumentDetailView')
    const { useDashboardDocumentDetailQuery } = await import('./queries')

    function DetailFromQuery() {
      const query = useDashboardDocumentDetailQuery('invoice', documentId)
      if (!query.data) return <p role="status">Loading synthetic detail</p>
      return <DocumentDetailView data={query.data} kind="invoice" showBooksLink={false} />
    }

    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DetailFromQuery />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await screen.findByRole('article')
    await userEvent.click(screen.getByText('1. SellPLUfromExtDB'))
    await waitFor(() => {
      const cached = client.getQueryData(
        apiQueryKeys.dashboardDocumentDetail('invoice', documentId),
      )
      expect(cached).toBeDefined()
      for (const sentinel of sentinels) expect(JSON.stringify(cached)).not.toContain(sentinel)
    })
    const text = view.container.textContent ?? ''
    for (const sentinel of sentinels) expect(text).not.toContain(sentinel)
    expect(text).toContain('Raw device payloads are excluded from Dashboard responses')
    expect(screen.queryByRole('button', { name: /copy|export/i })).not.toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      `/api/dashboard/documents/invoices/${documentId}`,
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    )
  })

  it('renders safe invoice diagnostic prose while excluding unsafe error text from the body, cache, and drawer', async () => {
    const lastErrorSentinel = 'BRASS-VIOLET-LANTERN-e26e384a9a9a'
    const diagnosticSentinels = [
      'MARBLE-ORCHID-6a9016b2411e',
      'COPPER-MOON-73ac026dc619',
      'SILVER-FOREST-3ca63c08d44f',
      'INDIGO-COMET-b29a6128dc45',
    ]
    const fixture = wire.invoiceRequestDiagnostic
    const baseDiagnostic = fixture.request.failureDiagnostic!
    const request = {
      ...fixture.request,
      lastError: { ...fixture.request.lastError!, message: lastErrorSentinel },
      failureDiagnostic: {
        ...baseDiagnostic,
        summary: diagnosticSentinels[0],
        observedFailure: diagnosticSentinels[1],
        explanation: diagnosticSentinels[2],
        guidance: diagnosticSentinels[3],
      },
    }
    const responseBody = projectInvoiceRequestDetail({ request })
    const serialized = JSON.stringify(responseBody)
    expect(serialized).not.toContain(lastErrorSentinel)
    for (const sentinel of diagnosticSentinels) expect(serialized).toContain(sentinel)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_DATA_MODE', 'api')
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.startsWith('/api/dashboard/invoice?')) return Response.json(responseBody)
      return Response.json(
        { error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Unavailable' } },
        { status: 502 },
      )
    })
    vi.stubGlobal('fetch', fetch)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { RecordDrawer } = await import('./ApiOperationalPages')
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <RecordDrawer
            selected={{ kind: 'invoice', id: fixture.request.requestId }}
            onClose={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await screen.findByRole('region', { name: 'Processing diagnostics' })
    expect(screen.getAllByText('Device rejection').length).toBeGreaterThan(0)
    expect(screen.getAllByText(diagnosticSentinels[0]!).length).toBeGreaterThan(0)
    expect(screen.getAllByText(diagnosticSentinels[1]!).length).toBeGreaterThan(0)
    expect(screen.getAllByText(diagnosticSentinels[2]!).length).toBeGreaterThan(0)
    expect(screen.getAllByText(diagnosticSentinels[3]!).length).toBeGreaterThan(0)
    await waitFor(() => {
      const cached = client.getQueryData(apiQueryKeys.dashboardInvoice(fixture.request.requestId))
      expect(cached).toBeDefined()
      expect(JSON.stringify(cached)).not.toContain(lastErrorSentinel)
      for (const sentinel of diagnosticSentinels) expect(JSON.stringify(cached)).toContain(sentinel)
    })
    const dom = document.body.textContent ?? ''
    expect(dom).not.toContain(lastErrorSentinel)
    for (const sentinel of diagnosticSentinels) expect(dom).toContain(sentinel)
    await userEvent.click(
      screen.getByRole('button', { name: `Copy request ID ${fixture.request.requestId}` }),
    )
    expect(writeText).toHaveBeenCalledWith(fixture.request.requestId)
    expect(writeText.mock.calls.flat().join(' ')).not.toMatch(
      /OPAQUE|BRASS|MARBLE|COPPER|SILVER|INDIGO/,
    )
  })

  it('omits unfamiliar text from snapshot responses, cache, expanded evidence, and accessible text', async () => {
    const snapshotSentinels = [
      'SNAPSHOT-NAME-OPAQUE-7e9ab2',
      'SNAPSHOT-DESCRIPTION-OPAQUE-bf25cd',
      'SNAPSHOT-HS-CODE-OPAQUE-4d1190',
      'SNAPSHOT-HS-NAME-OPAQUE-914f06',
      'SNAPSHOT-EXEMPTION-OPAQUE-82ec13',
      'SNAPSHOT-TAX-CLASS-OPAQUE-298afa',
      'SNAPSHOT-ITEM-ID-OPAQUE-836e0b',
      'SNAPSHOT-QUANTITY-CREDENTIAL-6e0f42',
      'SNAPSHOT-UNIT-PRICE-CREDENTIAL-77ac13',
    ]
    const upstream = documentDetailUpstreamSchema.parse({
      documentType: 'invoice',
      zohoDocumentId: documentId,
      document: { invoice_id: documentId, invoice_number: 'INV-SNAPSHOT-01', status: 'sent' },
      fiscalizationRequest: {
        status: 'Failed',
        snapshot: {
          capturedAt: '2026-12-18T08:00:00.000Z',
          lineItems: [
            {
              name: snapshotSentinels[0],
              description: snapshotSentinels[1],
              hsCode: snapshotSentinels[2],
              hsName: snapshotSentinels[3],
              exemptionNum: snapshotSentinels[4],
              taxClass: snapshotSentinels[5],
              itemId: snapshotSentinels[6],
              quantity: snapshotSentinels[7],
              unitPrice: snapshotSentinels[8],
            },
          ],
        },
      },
      reconciliation: null,
    })
    const responseBody = projectDocumentDetailEvidence(upstream)
    const serialized = JSON.stringify(responseBody)
    for (const sentinel of snapshotSentinels) expect(serialized).not.toContain(sentinel)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_DATA_MODE', 'api')
    const fetch = vi.fn().mockResolvedValue(Response.json(responseBody))
    vi.stubGlobal('fetch', fetch)
    const { DocumentDetailView } = await import('./DocumentDetailView')
    const { useDashboardDocumentDetailQuery } = await import('./queries')
    function SnapshotFromQuery() {
      const query = useDashboardDocumentDetailQuery('invoice', documentId)
      if (!query.data) return <p role="status">Loading</p>
      return <DocumentDetailView data={query.data} kind="invoice" showBooksLink={false} />
    }
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SnapshotFromQuery />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await screen.findByRole('article')
    await waitFor(() => {
      const cached = client.getQueryData(
        apiQueryKeys.dashboardDocumentDetail('invoice', documentId),
      )
      expect(cached).toBeDefined()
      for (const sentinel of snapshotSentinels)
        expect(JSON.stringify(cached)).not.toContain(sentinel)
    })
    const text = view.container.textContent ?? ''
    for (const sentinel of snapshotSentinels) expect(text).not.toContain(sentinel)
    expect(text).toContain(
      'Unrestricted source item text and identifiers without a verified value format are omitted from this response.',
    )
  })

  it('excludes unsafe credit-note attempt prose but preserves safe device error categories', async () => {
    const sentinel = 'BRASS-VIOLET-LANTERN-3ac0f30b1f5a'
    const snapshotSentinels = [
      'OPAQUE-CREDIT-SNAPSHOT-AMOUNT-76de',
      'OPAQUE-CREDIT-SNAPSHOT-QUANTITY-1ae8',
    ]
    const fixture = wire.creditNoteAttemptDiagnostic
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    const attempt = fixture.request.attempts[0]! as {
      errorDetails?: string | null
      deviceEvidence: Array<Record<string, unknown>>
    }
    const request = {
      ...fixture.request,
      snapshot: {
        ...fixture.request.snapshot,
        amount: snapshotSentinels[0],
        lines: fixture.request.snapshot.lines.map((line, index) =>
          index === 0 ? { ...line, quantity: snapshotSentinels[1] } : line,
        ),
      },
      attempts: [
        {
          ...attempt,
          errorDetails: sentinel,
          deviceEvidence: [
            { ...attempt.deviceEvidence[0], errorCategory: 'device_extension_failure_17' },
          ],
        },
      ],
    }
    const responseBody = projectCreditNoteRequestDetail({ request })
    expect(JSON.stringify(responseBody)).not.toContain(sentinel)
    for (const value of snapshotSentinels) expect(JSON.stringify(responseBody)).not.toContain(value)

    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_DATA_MODE', 'api')
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.startsWith('/api/dashboard/credit-note?')) return Response.json(responseBody)
      return Response.json(
        { error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Unavailable' } },
        { status: 502 },
      )
    })
    vi.stubGlobal('fetch', fetch)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { RecordDrawer } = await import('./ApiOperationalPages')
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <RecordDrawer
            selected={{ kind: 'credit_note', id: fixture.request.requestId }}
            onClose={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await screen.findByRole('region', { name: 'Processing diagnostics' })
    await userEvent.click(screen.getByText('Technical command details'))
    expect(screen.getByText('device_extension_failure_17')).toBeInTheDocument()
    await waitFor(() => {
      const cached = client.getQueryData(
        apiQueryKeys.dashboardCreditNote(fixture.request.requestId),
      )
      expect(cached).toBeDefined()
      expect(JSON.stringify(cached)).not.toContain(sentinel)
      for (const value of snapshotSentinels) expect(JSON.stringify(cached)).not.toContain(value)
    })
    expect(document.body.textContent).not.toContain(sentinel)
    for (const value of snapshotSentinels) expect(document.body.textContent).not.toContain(value)
    await userEvent.click(
      screen.getByRole('button', { name: `Copy request ID ${fixture.request.requestId}` }),
    )
    expect(writeText).toHaveBeenCalledWith(fixture.request.requestId)
    expect(writeText.mock.calls.flat().join(' ')).not.toContain(sentinel)
    for (const value of snapshotSentinels)
      expect(writeText.mock.calls.flat().join(' ')).not.toContain(value)
  })
})
