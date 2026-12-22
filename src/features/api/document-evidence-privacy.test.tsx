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
import { documentDetailUpstreamSchema } from './document-contracts'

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

  it('keeps invoice errors and diagnostics out of the network body, cache, and drawer', async () => {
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
    for (const sentinel of diagnosticSentinels) expect(serialized).not.toContain(sentinel)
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
    expect(within(diagnostics).getByText(/Unrestricted diagnostic text is omitted/)).toBeVisible()
    expect(within(diagnostics).getByText('Omitted from this response.')).toBeVisible()
    await waitFor(() => {
      const cached = client.getQueryData(apiQueryKeys.dashboardInvoice(fixture.request.requestId))
      expect(cached).toBeDefined()
      expect(JSON.stringify(cached)).not.toContain(lastErrorSentinel)
      for (const sentinel of diagnosticSentinels)
        expect(JSON.stringify(cached)).not.toContain(sentinel)
    })
    const dom = document.body.textContent ?? ''
    expect(dom).not.toContain(lastErrorSentinel)
    for (const sentinel of diagnosticSentinels) expect(dom).not.toContain(sentinel)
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

  it('keeps credit-note attempt text out of the network body, cache, and drawer', async () => {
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
          deviceEvidence: [{ ...attempt.deviceEvidence[0], errorCategory: sentinel }],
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
    const diagnostics = await screen.findByRole('region', { name: 'Processing diagnostics' })
    expect(within(diagnostics).getByText('Omitted from this response.')).toBeInTheDocument()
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
