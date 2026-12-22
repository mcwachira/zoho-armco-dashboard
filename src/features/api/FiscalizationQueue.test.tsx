// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FiscalizationQueue } from './FiscalizationQueue'
import { useFiscalizationQueueQuery } from './queries'

vi.mock('./queries', () => ({ useFiscalizationQueueQuery: vi.fn() }))

const sample = {
  snapshotAt: '2026-12-21T08:00:00.000Z',
  coverage: 'DURABLE_QUEUE_ONLY_LEGACY_DIRECT_PATHS_MAY_NOT_APPEAR',
  workerAvailability: 'UNKNOWN',
  currentlyExecuting: null,
  counts: {
    total: 1,
    pendingInvoices: 1,
    pendingCreditNotes: 0,
    claimed: 0,
    executionInProgressOrUncertain: 0,
  },
  page: 1,
  pageSize: 20,
  totalPages: 1,
  items: [
    {
      requestId: 'synthetic-request-01',
      documentType: 'invoice',
      zohoDocumentId: 'synthetic-document-01',
      documentNumber: null,
      queueState: 'PENDING',
      queueGeneration: 1,
      acceptedAt: '2026-12-21T07:59:00.000Z',
      fiscalizationStatus: 'Pending',
      outcomeVisibility: 'NOT_CONFIRMED',
      reconciliationStatus: null,
      writebackStatus: null,
      attemptCount: 0,
      waitingSeconds: 60,
      queuePosition: null,
    },
  ],
}

const query = vi.mocked(useFiscalizationQueueQuery)
const mount = () =>
  render(
    <MemoryRouter>
      <FiscalizationQueue />
    </MemoryRouter>,
  )

describe('FiscalizationQueue', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => cleanup())

  it('describes persisted state and unknown live information without false claims', () => {
    query.mockReturnValue({
      data: sample,
      isError: false,
      isFetching: false,
      isPending: false,
      refetch: vi.fn(),
    } as never)
    mount()
    expect(screen.getByText('Fiscalization Queue')).toBeTruthy()
    expect(screen.getByText('Worker availability:', { exact: false })).toBeTruthy()
    expect(screen.getByText('Live execution:', { exact: false })).toBeTruthy()
    expect(screen.getByText('Waiting for processing')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Scrollable fiscalization queue' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'View history' }).getAttribute('href')).toBe(
      '/requests?kind=invoice&id=synthetic-request-01',
    )
    expect(screen.getByRole('link', { name: 'synthetic-document-01' }).getAttribute('href')).toBe(
      '/invoices?id=synthetic-document-01',
    )
    expect(screen.getByText(/Some legacy requests may not appear here/)).toBeTruthy()
    expect(screen.getByText('Unknown', { exact: true })).toBeTruthy()
    expect(screen.getByText('Unavailable; no global position is reported')).toBeTruthy()
  })

  it.each([
    ['PENDING', 'Waiting for processing'],
    ['CLAIMED', 'Selected for processing'],
    ['EXECUTING', 'Execution start recorded'],
  ] as const)(
    'presents persisted %s without implying live device activity',
    (queueState, label) => {
      query.mockReturnValue({
        data: {
          ...sample,
          items: [{ ...sample.items[0], queueState }],
        },
        isError: false,
        isFetching: false,
        isPending: false,
        refetch: vi.fn(),
      } as never)
      mount()
      expect(screen.getByText(label)).toBeTruthy()
      expect(screen.getByText('Unavailable', { exact: true })).toBeTruthy()
      expect(screen.queryByText(/device is idle|device is executing/i)).toBeNull()
    },
  )

  it('preserves the credit-note document ID and middleware request ID in their respective links', () => {
    query.mockReturnValue({
      data: {
        ...sample,
        items: [
          {
            ...sample.items[0],
            requestId: 'synthetic-credit-request-02',
            documentType: 'credit_note',
            zohoDocumentId: 'synthetic-zoho-credit-02',
          },
        ],
      },
      isError: false,
      isFetching: false,
      isPending: false,
      refetch: vi.fn(),
    } as never)
    mount()
    expect(
      screen.getByRole('link', { name: 'synthetic-zoho-credit-02' }).getAttribute('href'),
    ).toBe('/credit-notes?id=synthetic-zoho-credit-02')
    expect(screen.getByRole('link', { name: 'View history' }).getAttribute('href')).toBe(
      '/requests?kind=credit_note&id=synthetic-credit-request-02',
    )
  })

  it('shows an empty queue only after a valid empty snapshot', () => {
    query.mockReturnValue({
      data: {
        ...sample,
        counts: { ...sample.counts, total: 0, pendingInvoices: 0 },
        items: [],
        totalPages: 0,
      },
      isError: false,
      isFetching: false,
      isPending: false,
      refetch: vi.fn(),
    } as never)
    mount()
    expect(screen.getByText('No pending requests in the durable queue.')).toBeTruthy()
  })

  it('preserves and labels the last valid snapshot as stale after refresh failure', () => {
    query.mockReturnValue({
      data: sample,
      isError: true,
      error: new Error('secret upstream detail'),
      isFetching: false,
      isPending: false,
      refetch: vi.fn(),
    } as never)
    mount()
    expect(screen.getByText(/last successful snapshot/i)).toBeTruthy()
    expect(screen.getByText(/Refresh failed/)).toBeTruthy()
    expect(screen.queryByText(/secret upstream detail/)).toBeNull()
  })

  it('shows monitoring unavailable without presenting an empty queue', () => {
    query.mockReturnValue({
      data: undefined,
      isError: true,
      error: new Error('upstream secret'),
      isFetching: false,
      isPending: false,
      refetch: vi.fn(),
    } as never)
    mount()
    expect(screen.getByRole('heading', { name: /Queue monitoring is unavailable/ })).toBeTruthy()
    expect(screen.queryByText(/No pending requests/)).toBeNull()
    expect(screen.queryByText(/upstream secret/)).toBeNull()
  })
})
