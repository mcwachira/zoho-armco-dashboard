// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { phase2bWireFixtures as fixtures } from './__fixtures__/phase-2b-dashboard-diagnostics'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript'
import { MemoryRouter } from 'react-router-dom'
import {
  mockInvoices,
  mockCreditNotes,
  mockInvoiceDetails,
  mockCreditNoteDetails,
} from './mock-api-fixtures'
import { creditNoteDocumentFixture, invoiceDocumentFixture } from './__fixtures__/document-fixtures'
import {
  projectCreditNoteRequestDetail,
  projectCreditNoteListPage,
  projectInvoiceRequestDetail,
  projectInvoiceListPage,
} from '../../../api/_lib/request-detail-evidence-projection'
import {
  dashboardCreditNoteDetailBrowserSchema,
  dashboardInvoiceDetailBrowserSchema,
  dashboardCreditNotePageBrowserSchema,
  dashboardInvoicePageBrowserSchema,
} from './schemas'

vi.mock('@/lib/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'admin' } }) }))

let ApiRequestsComponent: typeof import('./ApiRequests').ApiRequests | undefined
beforeEach(async () => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_DATA_MODE', 'api')
  ApiRequestsComponent = (await import('./ApiRequests')).ApiRequests
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})
function json(value: unknown, status = 200) {
  if (status === 200 && value && typeof value === 'object' && 'request' in value) {
    const request = (value as { request?: { documentType?: unknown } }).request
    if (request?.documentType === 'invoice') {
      if (!dashboardInvoiceDetailBrowserSchema.safeParse(value).success) {
        const projected = projectInvoiceRequestDetail(value)
        if (dashboardInvoiceDetailBrowserSchema.safeParse(projected).success) value = projected
      }
    } else if (request?.documentType === 'credit_note') {
      if (!dashboardCreditNoteDetailBrowserSchema.safeParse(value).success) {
        const projected = projectCreditNoteRequestDetail(value)
        if (dashboardCreditNoteDetailBrowserSchema.safeParse(projected).success) value = projected
      }
    }
  }
  if (
    status === 200 &&
    value &&
    typeof value === 'object' &&
    'items' in value &&
    Array.isArray((value as { items?: unknown }).items)
  ) {
    const items = (value as { items: Array<{ documentType?: unknown }> }).items
    const kind = items[0]?.documentType
    if (kind === 'invoice') {
      if (!dashboardInvoicePageBrowserSchema.safeParse(value).success) {
        const projected = projectInvoiceListPage(value)
        if (dashboardInvoicePageBrowserSchema.safeParse(projected).success) value = projected
      }
    } else if (kind === 'credit_note') {
      if (!dashboardCreditNotePageBrowserSchema.safeParse(value).success) {
        const projected = projectCreditNoteListPage(value)
        if (dashboardCreditNotePageBrowserSchema.safeParse(projected).success) value = projected
      }
    }
  }
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
async function mount(fetch: ReturnType<typeof vi.fn>, route = '/requests') {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_DATA_MODE', 'api')
  vi.stubGlobal('fetch', fetch)
  if (!ApiRequestsComponent) throw new Error('ApiRequests was not initialized in test setup')
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false, refetchInterval: false } } })
      }
    >
      <MemoryRouter initialEntries={[route]}>
        <ApiRequestsComponent />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
function requestFetch(total = 1) {
  return vi.fn(async (path: string) => {
    const sourceInvoiceId = path.match(/\/api\/dashboard\/documents\/invoices\/([^?]+)/)?.[1]
    if (sourceInvoiceId) {
      const zohoDocumentId = decodeURIComponent(sourceInvoiceId)
      const source = mockInvoices.find((item) => item.zohoDocumentId === zohoDocumentId)
      return json({
        documentType: 'invoice',
        zohoDocumentId,
        document: { ...invoiceDocumentFixture, invoice_id: zohoDocumentId },
        fiscalizationRequest: source
          ? { requestId: source.requestId, status: source.fiscalizationStatus }
          : null,
      })
    }
    const sourceCreditNoteId = path.match(/\/api\/dashboard\/documents\/credit-notes\/([^?]+)/)?.[1]
    if (sourceCreditNoteId) {
      const zohoDocumentId = decodeURIComponent(sourceCreditNoteId)
      return json({
        documentType: 'credit_note',
        zohoDocumentId,
        document: { ...creditNoteDocumentFixture, creditnote_id: zohoDocumentId },
        fiscalizationRequest: null,
      })
    }
    const writebackRequestId = path.match(/\/writebacks\/(?:invoices|credit-notes)\/([^?]+)/)?.[1]
    if (writebackRequestId)
      return json({ status: 'failed', requestId: decodeURIComponent(writebackRequestId) })
    if (path.includes('/invoice?')) return json(mockInvoiceDetails[mockInvoices[0].requestId])
    if (path.includes('/credit-note?'))
      return json(mockCreditNoteDetails[mockCreditNotes[1].requestId])
    const query = new URL(path, 'https://dashboard.test').searchParams
    return json({
      page: Number(query.get('page') ?? 1),
      pageSize: Number(query.get('pageSize') ?? 25),
      total,
      items: total
        ? path.startsWith('/api/dashboard/credit-notes')
          ? [mockCreditNotes[1]]
          : [mockInvoices[0]]
        : [],
    })
  })
}

describe('documented fiscalization request history', () => {
  it('keeps the request identifier accessible and lets a focused history region scroll by keyboard', async () => {
    await mount(requestFetch(3), '/requests?kind=invoice')
    const region = await screen.findByRole('region', { name: 'Request history' })
    Object.defineProperty(region, 'clientWidth', { configurable: true, value: 320 })
    Object.defineProperty(region, 'scrollWidth', { configurable: true, value: 1200 })
    region.focus()

    fireEvent.keyDown(region, { key: 'ArrowRight' })
    expect(region.scrollLeft).toBe(256)

    const requestButton = screen.getByRole('button', { name: 'demo-invoice-1001' })
    requestButton.focus()
    fireEvent.keyDown(requestButton, { key: 'ArrowRight' })
    expect(region.scrollLeft).toBe(256)
    expect(requestButton).toHaveTextContent('demo-invoice-1001')
    expect(requestButton).toHaveAttribute('title', 'demo-invoice-1001')

    fireEvent.keyDown(region, { key: 'ArrowLeft' })
    expect(region.scrollLeft).toBe(0)
  })

  it.each(['invoice', 'credit_note'] as const)(
    'shows a visible Books link on the %s request row when the source ID is present',
    async (kind) => {
      const source = kind === 'invoice' ? mockInvoices[0] : mockCreditNotes[0]
      const zohoDocumentId = '903000000000072369'
      const associated = { ...source, zohoDocumentId }
      const unassociated = {
        ...source,
        requestId: '5a59a16c-00d2-499b-bca3-6f617a073777',
        documentNumber: 'Missing source ID',
      }
      await mount(
        vi.fn(async () =>
          json({ page: 1, pageSize: 25, total: 2, items: [associated, unassociated] }),
        ),
        `/requests?kind=${kind}`,
      )

      const row = (await screen.findByText(source.documentNumber!)).closest('tr')!
      const link = within(row).getByRole('link', { name: 'Open in Books' })
      const module = kind === 'invoice' ? 'invoices' : 'creditnotes'
      expect(link).toHaveTextContent('Open in Books')
      expect(link).toHaveAttribute(
        'href',
        `https://books.zoho.com/app/941141787#/${module}/${zohoDocumentId}`,
      )
      expect(link).toHaveAttribute('target', '_blank')
      const missingRow = screen.getByText(unassociated.documentNumber).closest('tr')!
      expect(within(missingRow).queryByRole('link', { name: 'Open in Books' })).toBeNull()
    },
    10_000,
  )

  it.each(['invoice', 'credit_note'] as const)(
    'opens the original Zoho %s from its execution detail using its document association',
    async (kind) => {
      const source =
        kind === 'invoice'
          ? mockInvoiceDetails[mockInvoices[0].requestId]
          : mockCreditNoteDetails[mockCreditNotes[1].requestId]
      const zohoDocumentId = '903000000000072369'
      const request = { ...source.request, zohoDocumentId }
      const fallback = requestFetch()
      const detailRoute = kind === 'invoice' ? 'invoice' : 'credit-note'
      const fetch = vi.fn(async (path: string) =>
        path.startsWith(`/api/dashboard/${detailRoute}?`)
          ? json({ ...source, request })
          : fallback(path),
      )

      await mount(fetch, `/requests?kind=${kind}&id=${encodeURIComponent(request.requestId)}`)

      const drawer = await screen.findByRole('dialog')
      const link = await within(drawer).findByRole('link', { name: 'Open in Books' })
      const module = kind === 'invoice' ? 'invoices' : 'creditnotes'
      expect(link).toHaveAttribute(
        'href',
        `https://books.zoho.com/app/941141787#/${module}/${zohoDocumentId}`,
      )
    },
  )

  it('renders metadata-only request snapshots alongside the source Zoho invoice', async () => {
    const source = mockInvoiceDetails[mockInvoices[0]!.requestId]!
    const fallback = requestFetch()
    const request = {
      ...source.request,
      snapshot: {
        present: true,
        valid: true,
        version: 1,
        snapshotId: '5565037800b822c607d28bff3245a67ae29822b5f96ea843fcadef422ae21b1b',
      },
    }
    const fetch = vi.fn(async (path: string) =>
      path.startsWith('/api/dashboard/invoice?')
        ? json(projectInvoiceRequestDetail({ request }))
        : fallback(path),
    )

    await mount(fetch, `/requests?id=${encodeURIComponent(request.requestId)}`)

    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByRole('region', { name: 'Document information' }),
    ).toBeInTheDocument()
    expect(within(dialog).getByText('Zoho Books source invoice')).toBeInTheDocument()
    expect(within(dialog).getByText('Snapshot present').nextElementSibling).toHaveTextContent('Yes')
    expect(within(dialog).getByText('Snapshot valid').nextElementSibling).toHaveTextContent('Yes')
    expect(within(dialog).getByText('Snapshot ID').nextElementSibling).toHaveTextContent(
      'Unavailable',
    )
    expect(within(dialog).queryByText(request.snapshot.snapshotId)).not.toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: new RegExp(request.requestId) }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: new RegExp(request.zohoDocumentId) }),
    ).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      `/api/dashboard/invoice?id=${request.requestId}`,
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    )
    expect(fetch).toHaveBeenCalledWith(
      `/api/dashboard/documents/invoices/${request.zohoDocumentId}`,
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    )
  }, 15_000)

  it('uses the documented invoice history DTO and keeps execution, transmission and writeback independent', async () => {
    const fetch = requestFetch()
    await mount(fetch)
    const row = (await screen.findByText(mockInvoices[0].documentNumber!)).closest('tr')!
    expect(within(row).getByText('Succeeded')).toBeInTheDocument()
    expect(within(row).getByText('succeeded')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: mockInvoices[0].documentNumber! })).toHaveAttribute(
      'href',
      `/invoices?id=${mockInvoices[0].zohoDocumentId}`,
    )
    expect(fetch.mock.calls[0][0]).toBe('/api/dashboard/invoices?page=1&pageSize=25')
    expect(fetch.mock.calls.every(([path]) => !path.startsWith('/api/dashboard/requests'))).toBe(
      true,
    )
    expect(
      screen.getByText(/writeback recovery is a separate authenticated action/),
    ).toBeInTheDocument()
    expect(screen.getByText(/not the complete Zoho Books registers/)).toBeInTheDocument()
    expect(
      screen.getByText(/Documents never submitted to middleware are not included/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
  }, 15_000)
  it.each(['invoice', 'credit_note'] as const)(
    'shows confirmed %s receipt evidence from list data even when request details are unavailable',
    async (kind) => {
      const source = kind === 'invoice' ? mockInvoices[0] : mockCreditNotes[0]
      const row = {
        ...source,
        confirmedReceiptEvidence: true,
        receiptNumber: '000123456',
        qrCode: 'https://verification.example.test/?invoiceNo=000123456',
        fiscalizedAt: '2026-11-18T10:00:00Z',
      }
      const fetch = vi.fn(async () => json({ page: 1, pageSize: 25, total: 1, items: [row] }))
      await mount(fetch, `/requests?kind=${kind}`)
      const rendered = (await screen.findByText(source.documentNumber!)).closest('tr')!
      expect(within(rendered).getByText('000123456')).toBeInTheDocument()
      expect(within(rendered).getByRole('link', { name: /Open persisted QR/ })).toHaveAttribute(
        'href',
        row.qrCode,
      )
      expect(rendered.querySelector('time[datetime="2026-11-18T10:00:00Z"]')).toBeInTheDocument()
      expect(fetch).toHaveBeenCalledOnce()
    },
  )
  it('does not turn unconfirmed or inconsistent list evidence into a confirmed receipt', async () => {
    const row = {
      ...mockInvoices[0],
      confirmedReceiptEvidence: false,
      receiptNumber: 'UNCONFIRMED-RECEIPT',
      qrCode: 'https://verification.example.test/?invoiceNo=UNCONFIRMED-RECEIPT',
      fiscalizedAt: '2026-11-18T10:00:00Z',
    }
    await mount(vi.fn(async () => json({ page: 1, pageSize: 25, total: 1, items: [row] })))
    expect(await screen.findByText('No confirmed receipt')).toBeInTheDocument()
    expect(screen.queryByText('UNCONFIRMED-RECEIPT')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Open persisted QR/ })).not.toBeInTheDocument()
  })
  it.each(['TRANSMISSION_PENDING', null] as const)(
    'does not show %s as an outstanding transmission when no physical attempt is recorded',
    async (transmissionStatus) => {
      const row = {
        ...mockInvoices[0]!,
        fiscalizationStatus: 'Pending',
        transmissionStatus,
        attemptCount: 0,
        confirmedReceiptEvidence: false,
        receiptNumber: null,
        qrCode: null,
        fiscalizedAt: null,
      }
      const fetch = vi.fn(async () => json({ page: 1, pageSize: 25, total: 1, items: [row] }))
      await mount(fetch, '/requests?kind=invoice')
      const rendered = (await screen.findByText(row.documentNumber!)).closest('tr')!
      expect(within(rendered).getByText('No transmission attempt recorded')).toBeInTheDocument()
      expect(within(rendered).queryByText('TRANSMISSION_PENDING')).not.toBeInTheDocument()
    },
  )
  it('rejects malformed request IDs without opening a drawer or fetching details', async () => {
    const fetch = requestFetch()
    await mount(fetch, '/requests?id=..%2Fservices')
    expect(screen.getByRole('alert')).toHaveTextContent('The request ID is invalid')
    await screen.findByText(mockInvoices[0].documentNumber!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetch.mock.calls.every(([path]) => path.startsWith('/api/dashboard/invoices?'))).toBe(
      true,
    )
  })
  it.each([
    'page=garbage',
    'page=0',
    'page=1e2',
    'pageSize=101',
    'from=2026-02-30',
    'from=not-a-date',
    'from=2026-11-18&to=2026-11-01',
    'from=2024-01-01&to=2026-11-18',
    'status=MADE_UP',
    'kind=unknown',
  ])('rejects invalid request filters without broadening the query: %s', async (query) => {
    const fetch = requestFetch()
    await mount(fetch, `/requests?${query}`)
    expect(screen.getByRole('alert')).toHaveTextContent('Request filters are invalid')
    expect(screen.getByRole('button', { name: 'Refresh requests' })).toBeDisabled()
    expect(fetch).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await screen.findByText(mockInvoices[0].documentNumber!)
    expect(fetch).toHaveBeenCalledOnce()
  })
  it.each([
    ['invoice', 'Pending', null],
    ['invoice', 'InProgress', null],
    ['invoice', 'Failed', null],
    ['invoice', 'OutcomeUnknown', null],
    ['invoice', 'Failed', 'reconciliation_required'],
    ['credit_note', 'PENDING', null],
    ['credit_note', 'IN_PROGRESS', null],
    ['credit_note', 'FAILED', null],
    ['credit_note', 'RECONCILIATION_REQUIRED', 'reconciliation_required'],
    ['credit_note', 'MANUAL_REVIEW_REQUIRED', null],
  ] as const)(
    'displays %s execution %s and reconciliation %s without inferring a physical receipt state',
    async (kind, execution, reconciliation) => {
      const source = kind === 'invoice' ? mockInvoices[0] : mockCreditNotes[1]
      const row = {
        ...source,
        fiscalizationStatus: execution,
        reconciliationStatus: reconciliation,
        confirmedReceiptEvidence: false,
        receiptNumber: null,
        qrCode: null,
        fiscalizedAt: null,
      }
      const fetch = vi.fn(async () => json({ page: 1, pageSize: 25, total: 1, items: [row] }))
      await mount(fetch, `/requests?kind=${kind}`)
      const rendered = (await screen.findByText(source.documentNumber!)).closest('tr')!
      expect(within(rendered).getByText(execution)).toBeInTheDocument()
      if (reconciliation) expect(within(rendered).getByText(reconciliation)).toBeInTheDocument()
      expect(screen.getByText(/not the current physical G03 receipt state/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'View current G03 receipt state' })).toHaveAttribute(
        'href',
        '/device',
      )
      expect(screen.queryByRole('heading', { name: /Receipt state:/ })).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: /retry|resubmit|cancel|fiscalize/i }),
      ).not.toBeInTheDocument()
      expect(fetch.mock.calls.length).toBeGreaterThan(0)
    },
  )

  it('loads credit-note requests and manual-review state without fabricating customer data', async () => {
    const fetch = requestFetch()
    await mount(fetch, '/requests?kind=credit_note&status=MANUAL_REVIEW_REQUIRED')
    const row = (await screen.findByText(mockCreditNotes[1].documentNumber!)).closest('tr')!
    expect(within(row).getByText('MANUAL_REVIEW_REQUIRED')).toBeInTheDocument()
    expect(within(row).getAllByText('Unavailable').length).toBeGreaterThan(0)
    expect(fetch.mock.calls[0][0]).toContain('/api/dashboard/credit-notes?')
    expect(fetch.mock.calls[0][0]).toContain('state=MANUAL_REVIEW_REQUIRED')
    expect(fetch.mock.calls[0][0]).not.toContain('status=')
    expect(screen.queryByLabelText('Transmission status')).not.toBeInTheDocument()
  })
  it('preserves filters when opening and closing documented invoice detail with persisted evidence', async () => {
    const fetch = requestFetch()
    await mount(fetch, `/requests?status=Succeeded&id=${mockInvoices[0].requestId}`)
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('Confirmed receipt evidence')
    expect(await within(dialog).findByText('UI fixture description')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Open persisted QR/ })).toHaveAttribute(
      'href',
      mockInvoices[0].qrCode,
    )
    expect(within(dialog).getAllByText('Attempt history').length).toBeGreaterThan(0)
    expect(within(dialog).getByText('Request timeline')).toBeInTheDocument()
    expect(
      fetch.mock.calls.some(
        ([path]) => path === `/api/dashboard/invoice?id=${mockInvoices[0].requestId}`,
      ),
    ).toBe(true)
    expect(
      fetch.mock.calls.some(
        ([path]) => path === `/api/dashboard/documents/invoices/${mockInvoices[0].zohoDocumentId}`,
      ),
    ).toBe(true)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close details' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('Succeeded')
  })
  it('opens credit-note detail with its distinct diagnostics and receipt state', async () => {
    const fetch = requestFetch()
    await mount(fetch, `/requests?kind=credit_note&id=${mockCreditNotes[1].requestId}`)
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('Persisted diagnostics')
    expect(within(dialog).getByText('No confirmed receipt evidence')).toBeInTheDocument()
    expect(within(dialog).getByText('Original invoice relationship')).toBeInTheDocument()
    expect(within(dialog).getByText('Device attempt 1 completed')).toBeInTheDocument()
    const timeline = within(dialog).getByText('Persisted request timeline').parentElement!
    const timelineTimes = Array.from(timeline.querySelectorAll('time')).map((element) =>
      new Date(element.textContent!).getTime(),
    )
    expect(timelineTimes).toEqual([...timelineTimes].sort((a, b) => a - b))
    expect(
      fetch.mock.calls.some(
        ([path]) => path === `/api/dashboard/credit-note?id=${mockCreditNotes[1].requestId}`,
      ),
    ).toBe(true)
  })
  it('reads the source credit note using its Zoho identity separately from its execution', async () => {
    const fetch = requestFetch()
    const { requestId, zohoDocumentId } = mockCreditNotes[1]
    await mount(fetch, `/requests?kind=credit_note&id=${requestId}`)

    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByRole('region', { name: 'Document information' }),
    ).toBeInTheDocument()
    expect(within(dialog).getByText('Zoho Books source credit note')).toBeInTheDocument()
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(
      expect.arrayContaining([
        `/api/dashboard/credit-note?id=${requestId}`,
        `/api/dashboard/documents/credit-notes/${zohoDocumentId}`,
      ]),
    )
  })

  it.each(['invoice', 'credit_note'] as const)(
    'keeps %s execution evidence when the independent source-document read fails',
    async (kind) => {
      const isInvoice = kind === 'invoice'
      const { requestId, zohoDocumentId } = isInvoice ? mockInvoices[0] : mockCreditNotes[1]
      const sourcePath = `/api/dashboard/documents/${isInvoice ? 'invoices' : 'credit-notes'}/${zohoDocumentId}`
      const fallback = requestFetch()
      const fetch = vi.fn(async (path: string) =>
        path === sourcePath
          ? json(
              { error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Fixture source failure' } },
              503,
            )
          : fallback(path),
      )
      await mount(fetch, `/requests?kind=${kind}&id=${requestId}`)

      const dialog = await screen.findByRole('dialog')
      expect(await within(dialog).findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(
        'details unavailable',
      )
      expect(within(dialog).getByText('Attempt history')).toBeInTheDocument()
      expect(
        within(dialog).getByText(isInvoice ? 'Request timeline' : 'Persisted request timeline'),
      ).toBeInTheDocument()
    },
    10_000,
  )

  it('shows the BFF contract error and correlation ID without requesting a source document', async () => {
    const { requestId } = mockInvoices[0]
    const correlationId = 'fixture-upstream-correlation'
    const fallback = requestFetch()
    const fetch = vi.fn(async (path: string) =>
      path === `/api/dashboard/invoice?id=${requestId}`
        ? json(
            {
              error: {
                code: 'UPSTREAM_CONTRACT_ERROR',
                message: 'The middleware response did not match the dashboard contract.',
                requestId: correlationId,
              },
            },
            502,
          )
        : fallback(path),
    )
    await mount(fetch, `/requests?id=${requestId}`)

    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByText(
        new RegExp(`UPSTREAM_CONTRACT_ERROR.*${correlationId}`),
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument()
    expect(within(dialog).queryByText('Attempt history')).not.toBeInTheDocument()
    expect(fetch.mock.calls.some(([path]) => path.startsWith('/api/dashboard/documents/'))).toBe(
      false,
    )
  }, 10_000)

  it('shows reporting attempts and invoice retry counts separately from confirmed receipt evidence', async () => {
    const source = mockInvoiceDetails[mockInvoices[0].requestId]
    const fallback = requestFetch()
    const fetch = vi.fn(async (path: string) =>
      path.includes('/invoice?')
        ? json({
            request: {
              ...source.request,
              etims: {
                status: 'reconciliation_required',
                reconciliationRequired: true,
                attempts: [
                  {
                    attemptNumber: 2,
                    attemptType: 'poll',
                    outcome: 'Failed',
                    startedAt: '2026-11-14T10:00:00Z',
                    completedAt: '2026-11-14T10:01:00Z',
                    errorCategory: 'READ_TIMEOUT',
                  },
                ],
              },
              writeback: { ...source.request.writeback!, retryCount: 3 },
            },
          })
        : fallback(path),
    )
    await mount(fetch, `/requests?id=${mockInvoices[0].requestId}`)
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('poll attempt 2')).toBeInTheDocument()
    expect(within(dialog).queryByText('READ_TIMEOUT')).not.toBeInTheDocument()
    expect(
      within(dialog).getByText('Additional attempt detail').nextElementSibling,
    ).toHaveTextContent('Omitted from this response.')
    expect(
      within(dialog)
        .getAllByText('Retry count')
        .some((label) => label.parentElement?.textContent === 'Retry count3'),
    ).toBe(true)
    expect(within(dialog).getByRole('link', { name: /Open persisted QR/ })).toHaveAttribute(
      'href',
      source.request.evidence!.qrVerificationUrl,
    )
    expect(fetch.mock.calls.every(([path]) => path.startsWith('/api/dashboard/'))).toBe(true)
  })
  it('passes search, date and middleware-only filters to persisted history and resets pagination', async () => {
    const fetch = requestFetch(51)
    await mount(fetch, '/requests?page=2')
    await screen.findByText('51 matching requests - Page 2')
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Search requests'), 'INV-42')
    await user.click(screen.getByRole('button', { name: /^Search$/ }))
    await user.selectOptions(screen.getByLabelText('Transmission status'), 'TRANSMISSION_PENDING')
    await user.selectOptions(
      screen.getByLabelText('Reconciliation status'),
      'reconciliation_required',
    )
    await user.selectOptions(screen.getByLabelText('Writeback status'), 'failed')
    await user.type(screen.getByLabelText('Created from (UTC)'), '2026-11-01')
    await user.type(screen.getByLabelText('Created to (UTC)'), '2026-11-14')
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(([path]) => {
          const query = new URL(path, 'https://dashboard.test').searchParams
          return (
            query.get('page') === '1' &&
            query.get('search') === 'INV-42' &&
            query.get('transmissionStatus') === 'TRANSMISSION_PENDING' &&
            query.get('reconciliationStatus') === 'reconciliation_required' &&
            query.get('writebackStatus') === 'failed' &&
            query.get('createdFrom') === '2026-11-01T00:00:00.000Z' &&
            query.get('createdTo') === '2026-11-14T23:59:59.999Z'
          )
        }),
      ).toBe(true),
    )
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByText('51 matching requests - Page 2')
  })
  it('shows real errors rather than a successful empty register', async () => {
    await mount(
      vi.fn(async () =>
        json({ error: { code: 'READ_FAILED', message: 'History unavailable' } }, 503),
      ),
    )
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(
      'Request data unavailable',
    )
    expect(screen.queryByText('No requests match these filters.')).not.toBeInTheDocument()
    expect(screen.queryByText(/matching requests - Page/)).not.toBeInTheDocument()
  })
  it('shows zero only for a successful empty persisted page', async () => {
    await mount(requestFetch(0))
    await screen.findByText('No requests match these filters.')
    expect(screen.getByText('0 matching requests - Page 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })
})

describe('invoice and credit-note processing error visibility', () => {
  it.each(['invoice', 'credit_note'] as const)(
    'shows %s identity, failed stage, errors, uncertainty and separate writeback evidence',
    async (kind) => {
      const invoice = mockInvoiceDetails[mockInvoices[0].requestId]!.request
      const credit = mockCreditNoteDetails[mockCreditNotes[1].requestId]!.request
      const source = kind === 'invoice' ? invoice : credit
      const stage = kind === 'invoice' ? 'device' : 'CREDIT_NOTE_LINE'
      const code = kind === 'invoice' ? 'G03_TIMEOUT' : 'G03_COMMAND_REJECTED'
      const message = 'The recorded device operation did not provide a confirmed result.'
      const attempt =
        kind === 'invoice'
          ? {
              ...invoice.attempts[0]!,
              stage,
              outcome: 'outcome_unknown',
              errorCode: code,
              errorMessage: message,
            }
          : {
              ...credit.attempts[0]!,
              stage,
              status: 'OUTCOME_UNKNOWN',
              errorCategory: code,
              errorDetails: message,
              deviceEvidence: [],
            }
      const writeback = {
        status: 'failed',
        writtenCustomFieldIds: [],
        errorCategory: 'ZOHO_UPDATE_REJECTED',
        createdAt: '2026-11-17T10:00:00Z',
        updatedAt: '2026-11-17T10:01:00Z',
        completedAt: null,
        ...(kind === 'invoice' ? { retryCount: 1 } : {}),
      }
      const request = {
        ...source,
        fiscalizationStatus: kind === 'invoice' ? 'OutcomeUnknown' : 'RECONCILIATION_REQUIRED',
        reconciliationStatus: 'reconciliation_required',
        confirmedReceiptEvidence: false,
        receiptNumber: null,
        qrCode: null,
        fiscalizedAt: null,
        attempts: [attempt],
        evidence: null,
        writeback,
        writebackStatus: 'failed',
        lastError: { code, message },
      }
      const fallback = requestFetch()
      const fetch = vi.fn(async (path: string) =>
        path.includes(kind === 'invoice' ? '/invoice?' : '/credit-note?')
          ? json({ request })
          : fallback(path),
      )
      await mount(fetch, '/requests?kind=' + kind + '&id=' + source.requestId)
      const dialog = await screen.findByRole('dialog')
      const diagnostics = await within(dialog).findByRole('region', {
        name: 'Processing diagnostics',
      })
      expect(within(diagnostics).getByText(source.documentNumber!)).toBeInTheDocument()
      expect(within(diagnostics).getByText(source.requestId)).toBeInTheDocument()
      expect(within(diagnostics).getByText(stage)).toBeInTheDocument()
      expect(within(diagnostics).queryByText(code)).not.toBeInTheDocument()
      expect(within(diagnostics).queryByText(message)).not.toBeInTheDocument()
      expect(
        within(diagnostics).getByText('Technical error detail').nextElementSibling,
      ).toHaveTextContent('Not reported.')
      expect(within(diagnostics).getByText('Device contact').nextElementSibling).toHaveTextContent(
        'Not established by this API response; an attempt alone does not prove contact',
      )
      expect(
        within(diagnostics).getByText('Fiscal receipt outcome').nextElementSibling,
      ).toHaveTextContent('No confirmed fiscal receipt evidence')
      expect(
        within(diagnostics).getByText('Zoho writeback state').nextElementSibling,
      ).toHaveTextContent('failed')
      expect(
        within(diagnostics).getByText('Zoho writeback error').nextElementSibling,
      ).toHaveTextContent('Omitted from this response.')
      expect(diagnostics).toHaveTextContent('whether the G03 currently has an open receipt')
      expect(within(dialog).getByRole('button', { name: 'Reconcile' })).toBeEnabled()
      expect(fetch.mock.calls.every(([path]) => path.startsWith('/api/dashboard/'))).toBe(true)
    },
  )

  it('does not invent a failed stage or device contact when no attempt is persisted', async () => {
    const source = mockInvoiceDetails[mockInvoices[0].requestId]!.request
    const fallback = requestFetch()
    const fetch = vi.fn(async (path: string) =>
      path.includes('/invoice?')
        ? json({
            request: {
              ...source,
              fiscalizationStatus: 'Failed',
              confirmedReceiptEvidence: false,
              attempts: [],
              evidence: null,
              receiptNumber: null,
              qrCode: null,
              fiscalizedAt: null,
              lastError: {
                code: 'VALIDATION_REJECTED',
                message: 'The document failed validation.',
              },
            },
          })
        : fallback(path),
    )
    await mount(fetch, '/requests?id=' + source.requestId)
    const diagnostics = await screen.findByRole('region', { name: 'Processing diagnostics' })
    expect(
      within(diagnostics).getByText('Latest stage with recorded error').nextElementSibling,
    ).toHaveTextContent('Not reported')
    expect(
      within(diagnostics).getByText('Recorded attempt outcome').nextElementSibling,
    ).toHaveTextContent('Not reported')
    expect(within(diagnostics).queryByText('VALIDATION_REJECTED')).not.toBeInTheDocument()
    expect(
      within(diagnostics).queryByText('The document failed validation.'),
    ).not.toBeInTheDocument()
    expect(
      within(diagnostics).getByText('Technical error detail').nextElementSibling,
    ).toHaveTextContent('Not reported')
    expect(within(diagnostics).getByText('Device contact').nextElementSibling).toHaveTextContent(
      'Not established',
    )
  })

  it('retains confirmed fiscal evidence when only Zoho writeback failed', async () => {
    const source = mockInvoiceDetails[mockInvoices[0].requestId]!.request
    const fallback = requestFetch()
    const fetch = vi.fn(async (path: string) =>
      path.includes('/invoice?')
        ? json({
            request: {
              ...source,
              writebackStatus: 'failed',
              writeback: {
                ...source.writeback!,
                status: 'failed',
                errorCategory: 'ZOHO_UPDATE_REJECTED',
              },
            },
          })
        : fallback(path),
    )
    await mount(fetch, '/requests?id=' + source.requestId)
    const diagnostics = await screen.findByRole('region', { name: 'Processing diagnostics' })
    expect(
      within(diagnostics).getByText('Recorded processing state').nextElementSibling,
    ).toHaveTextContent('Succeeded')
    expect(
      within(diagnostics).getByText('Fiscal receipt outcome').nextElementSibling,
    ).toHaveTextContent('Confirmed fiscal receipt evidence persisted')
    expect(within(diagnostics).getByText('Device contact').nextElementSibling).toHaveTextContent(
      'Confirmed by persisted receipt evidence',
    )
    expect(
      within(diagnostics).getByText('Zoho writeback state').nextElementSibling,
    ).toHaveTextContent('failed')
    expect(
      within(diagnostics).getByText('Zoho writeback error').nextElementSibling,
    ).toHaveTextContent('Omitted from this response.')
    expect(screen.queryByText('Receipt state: OPEN')).not.toBeInTheDocument()
  })
})

describe('Phase 2B request and attempt projections', () => {
  async function showDetail({
    request,
  }: {
    request: { documentType: 'invoice' | 'credit_note'; requestId: string }
  }) {
    const fallback = requestFetch()
    const path = request.documentType === 'invoice' ? '/invoice?' : '/credit-note?'
    const fetch = vi.fn(async (url: string) =>
      url.includes(path) ? json({ request }) : fallback(url),
    )
    await mount(fetch, `/requests?kind=${request.documentType}&id=${request.requestId}`)
    return screen.findByRole('region', { name: 'Processing diagnostics' })
  }

  it('renders the untouched authoritative invoice source snapshot and empty timeline', async () => {
    const fixturePath =
      '/home/mcwachira/Projects/zoho-armco-handoff/phase-2e/phase-2b-dashboard-diagnostics.ts'
    const filesystem = (
      globalThis as unknown as {
        process: { getBuiltinModule(specifier: string): Record<string, unknown> }
      }
    ).process.getBuiltinModule('node:fs/promises')
    const source = await (
      filesystem['readFile'] as (path: string, encoding: string) => Promise<string>
    )(fixturePath, 'utf8')
    const javascript = transpileModule(source, {
      compilerOptions: { module: ModuleKind.ES2022, target: ScriptTarget.ES2022 },
    }).outputText
    const encoded = btoa(
      Array.from(new TextEncoder().encode(javascript), (byte) => String.fromCharCode(byte)).join(
        '',
      ),
    )
    const moduleUrl = `data:text/javascript;base64,${encoded}`
    const authoritative = (await import(/* @vite-ignore */ moduleUrl)) as {
      phase2bWireFixtures: typeof fixtures
    }
    const detail = authoritative.phase2bWireFixtures.legacyInvoiceDetail
    await showDetail(detail)
    const drawer = screen.getByRole('dialog')
    expect(
      within(drawer).getByRole('region', { name: 'Invoice snapshot lines' }),
    ).toBeInTheDocument()
    const invoiceSnapshot = within(drawer)
      .getByRole('heading', { name: 'Zoho invoice source snapshot' })
      .closest('section')!
    expect(
      within(invoiceSnapshot).getByText('Invoice number').nextElementSibling,
    ).toHaveTextContent('Unavailable')
    expect(within(drawer).getByText('Affected document').nextElementSibling).toHaveTextContent(
      'INV-SYNTHETIC-001',
    )
    const invoiceLines = within(invoiceSnapshot).getByRole('table', {
      name: 'Invoice snapshot lines',
    })
    expect(within(invoiceLines).getAllByText('100.00')).toHaveLength(2)
    expect(within(invoiceSnapshot).getByText('16.00')).toBeInTheDocument()
    expect(within(invoiceSnapshot).getByText('116.00')).toBeInTheDocument()
    expect(
      within(drawer).getByText('No timeline events were included in this response.'),
    ).toBeInTheDocument()
  })

  it.each([
    fixtures.successfulExecutionAfterEarlierFailure,
    fixtures.successfulCreditNoteAfterEarlierFailure,
  ])(
    'keeps prior failure evidence out of the successful $request.documentType summary',
    async (detail) => {
      const current = await showDetail(detail)
      expect(current).not.toHaveTextContent(/device_rejection_40|underlying cause is unknown/)
      expect(screen.getByRole('region', { name: 'Attempt 1 diagnostic' })).toHaveTextContent(
        'Device rejection',
      )
      expect(screen.queryByRole('region', { name: 'Attempt 2 diagnostic' })).toBeNull()
      expect(screen.getByRole('link', { name: 'View logs' }).getAttribute('href')).toContain(
        'logRequestId=' + detail.request.requestId,
      )
    },
  )

  it('separates confirmed fiscal issuance and failed writeback', async () => {
    await showDetail(fixtures.confirmedFiscalizationFailedWriteback)
    const diagnostic = screen.getAllByRole('region', { name: 'Request diagnostic' })[0]!
    expect(
      within(diagnostic).getByText('Fiscal receipt outcome').nextElementSibling,
    ).toHaveTextContent('Confirmed')
    expect(within(diagnostic).getByText('Writeback state').nextElementSibling).toHaveTextContent(
      'failed',
    )
    expect(diagnostic).toHaveTextContent('do not repeat physical fiscalization')
  })

  it('keeps uncertainty and reconciliation separate from the recorded rejection', async () => {
    const current = await showDetail(fixtures.uncertainFiscalOutcome)
    const diagnostic = screen.getAllByRole('region', { name: 'Request diagnostic' })[0]!
    expect(diagnostic).toHaveTextContent('Uncertain')
    expect(diagnostic).toHaveTextContent('PENDING')
    expect(diagnostic).toHaveTextContent(
      'A persisted operation failure is observed; its underlying cause is not established.',
    )
    expect(current).not.toHaveTextContent('Synthetic command response.')
  })

  it('keeps distinct historical diagnostics in wire order with the original errors', async () => {
    await showDetail(fixtures.multipleIndependentHistoricalFailures)
    const prominent = screen.getByRole('alert')
    expect(prominent).toHaveTextContent('Attempt 1: item_registration')
    expect(prominent).toHaveTextContent('Attempt 2: receipt_opening')
    const history = screen.getAllByRole('region', { name: /Attempt \d+ diagnostic/ })
    expect(history).toHaveLength(2)
    expect(history[0]).toHaveTextContent('Item registration')
    expect(history[1]).toHaveTextContent('Receipt opening')
    expect(
      screen.getAllByText(
        'A persisted operation failure is observed; its underlying cause is not established.',
      ).length,
    ).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Synthetic recorded failure.')).toHaveLength(3)
    expect(screen.queryByText('Synthetic command response.')).not.toBeInTheDocument()
  })

  it('highlights validated failed command line and product evidence in the request summary', async () => {
    const detail = structuredClone(fixtures.deviceResult40UnknownCause) as unknown as {
      request: {
        requestId: string
        documentType: 'credit_note'
        attempts: Array<{ deviceEvidence?: unknown[] }>
      }
    }
    detail.request.attempts[0]!.deviceEvidence = [
      {
        command: 'SellPLUfromExtDB',
        outcome: 'command_error',
        status: 'command_error',
        stage: 'CREDIT_NOTE_LINE',
        productLineNumber: 2,
        resultCode: 40,
        errorMessage: 'ZFPLabServer command failed with result code 40.',
        arguments: { NamePLU: 'TRANSPORT CHARGES', LineNumber: 2 },
      },
    ]

    await showDetail(detail)
    const prominent = screen.getByRole('alert')
    expect(prominent).toHaveTextContent('line 2')
    expect(prominent).toHaveTextContent('product TRANSPORT CHARGES')
    expect(prominent).toHaveTextContent('recorded device code 40')
    expect(prominent).toHaveTextContent('ZFPLabServer command failed with result code 40.')
  })

  it('isolates malformed and null projections without losing request or attempt details', async () => {
    const { request } = fixtures.explicitNullDiagnostic
    const detail = {
      request: { ...request, failureDiagnostic: { evidence: { nested: { field: 'private' } } } },
    }
    const current = await showDetail(detail)
    const diagnostic = screen.getAllByRole('region', { name: 'Request diagnostic' })[0]!
    expect(diagnostic).toHaveTextContent('FISCALIZATION FAILED')
    expect(diagnostic).toHaveTextContent(
      'Fiscalization failed, but the Middleware did not provide a failure reason.',
    )
    expect(screen.getByText('Attempt 1 diagnostic unavailable.')).toBeInTheDocument()
    expect(current).toHaveTextContent('Technical error detail')
    expect(current).not.toHaveTextContent('Synthetic recorded device response.')
    expect(screen.queryByText(/private/)).toBeNull()
  })
})
