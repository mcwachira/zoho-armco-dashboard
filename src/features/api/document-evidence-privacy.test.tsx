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

    expect(screen.getByText('Fiscalization requires reconciliation')).toBeInTheDocument()
    expect(
      screen.getByText(
        'The available evidence does not establish the underlying cause or whether a fiscal receipt was issued. Review the recorded attempts and reconciliation evidence before submitting another physical fiscalization request.',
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
    const diagnostics = await screen.findByRole('region', { name: 'Processing diagnostics' })
    expect(within(diagnostics).getByText('Device rejection')).toBeInTheDocument()
    expect(within(diagnostics).getByText(diagnosticSentinels[0]!)).toBeVisible()
    expect(within(diagnostics).getByText(diagnosticSentinels[1]!)).toBeVisible()
    expect(within(diagnostics).getByText(diagnosticSentinels[2]!)).toBeVisible()
    expect(within(diagnostics).getByText(diagnosticSentinels[3]!)).toBeVisible()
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
