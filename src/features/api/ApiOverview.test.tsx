// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mockOverview,
  mockManualReview,
  mockServiceHealth,
  mockInvoices,
} from './mock-api-fixtures'
import type { GlobalDateRange } from '@/types/dashboard'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

let ApiOverviewComponent: typeof import('./ApiOperationalPages').ApiOverview | undefined
beforeEach(async () => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_DATA_MODE', 'api')
  ApiOverviewComponent = (await import('./ApiOperationalPages')).ApiOverview
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function mountOverview(
  overviewResponse: (url: URL) => Response | Promise<Response>,
  range: GlobalDateRange = '24h',
  route = '/overview',
  overrides: Record<string, (url: URL) => Response | Promise<Response>> = {},
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchInterval: false } },
  }),
) {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_DATA_MODE', 'api')
  const fetch = vi.fn(async (path: string) => {
    const url = new URL(path, 'https://dashboard.test')
    const override = overrides[url.pathname]
    if (override) return override(url)
    if (url.pathname === '/api/dashboard/overview') return overviewResponse(url)
    if (url.pathname === '/api/dashboard/services') return json(mockServiceHealth)
    if (url.pathname === '/api/dashboard/manual-review')
      return json({ ...mockManualReview, pageSize: 1, items: mockManualReview.items.slice(0, 1) })
    if (url.pathname === '/api/device/g03/current-receipt') return json(null, 503)
    return json({ page: 1, pageSize: 25, total: 0, items: [] })
  })
  vi.stubGlobal('fetch', fetch)
  if (!ApiOverviewComponent) throw new Error('ApiOverview was not initialized in test setup')
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <ApiOverviewComponent range={range} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetch
}

describe('Overview date requests and existing response presentation', () => {
  it('does not request overview or histories for an invalid applied custom range', async () => {
    const fetch = await mountOverview(
      () => {
        throw new Error('An invalid date range must not reach the transport.')
      },
      '24h',
      '/overview?createdFrom=2026-11-18&createdTo=2026-11-01',
    )
    expect(screen.getByRole('alert')).toHaveTextContent('ordered and no longer than 366 days')
    expect(
      fetch.mock.calls.some(([path]) =>
        /\/api\/dashboard\/(overview|invoices|credit-notes)\?/.test(path),
      ),
    ).toBe(false)
    expect(screen.queryByText('FISCALIZATION REQUESTS')).not.toBeInTheDocument()
  })

  it('uses custom Nairobi dates for overview and history requests', async () => {
    const fetch = await mountOverview(
      (url) =>
        json(
          mockOverview(url.searchParams.get('createdFrom')!, url.searchParams.get('createdTo')!),
        ),
      '24h',
      '/overview?createdFrom=2026-11-01&createdTo=2026-11-18',
    )
    await screen.findByText('FISCALIZATION REQUESTS')
    for (const [path] of fetch.mock.calls.filter(([path]) =>
      /\/api\/dashboard\/(overview|invoices|credit-notes)\?/.test(path),
    )) {
      const params = new URL(path, 'https://dashboard.test').searchParams
      expect(params.get('createdFrom')).toBe('2026-11-01T00:00:00.000+03:00')
      expect(params.get('createdTo')).toBe('2026-11-18T23:59:59.999+03:00')
      expect(params.has('from') || params.has('to')).toBe(false)
    }
  })
  it('advances rolling date bounds during polling and an explicit dashboard refresh', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-11-18T12:00:00.000Z'))
    const fetch = await mountOverview((url) =>
      json(mockOverview(url.searchParams.get('createdFrom')!, url.searchParams.get('createdTo')!)),
    )
    expect(await screen.findByText('FISCALIZATION REQUESTS')).toBeInTheDocument()
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([path]) =>
            path.startsWith('/api/dashboard/overview?') &&
            new URL(path, 'https://dashboard.test').searchParams.get('createdTo') ===
              '2026-11-18T12:00:30.000Z',
        ),
      ).toBe(true),
    )
    vi.setSystemTime(new Date('2026-11-18T12:00:45.000Z'))
    await act(async () => {
      window.dispatchEvent(new Event('dashboard:refresh-range'))
    })
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([path]) =>
            path.startsWith('/api/dashboard/overview?') &&
            new URL(path, 'https://dashboard.test').searchParams.get('createdTo') ===
              '2026-11-18T12:00:45.000Z',
        ),
      ).toBe(true),
    )
  }, 15_000)

  it.each([
    ['24h', '2026-11-17T12:34:56.789Z'],
    ['7d', '2026-11-11T12:34:56.789Z'],
    ['30d', '2026-10-19T12:34:56.789Z'],
  ] as const)(
    'preserves the %s rolling range and renders the returned available data',
    async (range, from) => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-11-18T12:34:56.789Z'))
      const fetch = await mountOverview((url) => {
        const payload = mockOverview(
          url.searchParams.get('createdFrom')!,
          url.searchParams.get('createdTo')!,
        )
        if (payload.availability !== 'available')
          throw new Error('Expected existing available fixture')
        payload.metrics.invoices.totalRequests = 12
        payload.metrics.creditNotes.totalRequests = 3
        return json(payload)
      }, range)
      const card = (await screen.findByText('FISCALIZATION REQUESTS')).closest('.stat-card')!
      expect(within(card as HTMLElement).getByText('15')).toBeInTheDocument()
      expect(screen.getByText(from.slice(0, 10) + ' to 2026-11-18')).toBeInTheDocument()
      const calls = fetch.mock.calls.filter(([path]) => path.startsWith('/api/dashboard/overview?'))
      expect(calls).toHaveLength(1)
      const url = new URL(calls[0]![0], 'https://dashboard.test')
      expect(Object.fromEntries(url.searchParams)).toEqual({
        createdFrom: from,
        createdTo: '2026-11-18T12:34:56.789Z',
      })
      expect(screen.getByText('No recent requests in this range')).toBeInTheDocument()
    },
    15_000,
  )

  it('keeps the existing loading state until the Overview response arrives', async () => {
    let resolveOverview!: (response: Response) => void
    const response = new Promise<Response>((resolve) => {
      resolveOverview = resolve
    })
    await mountOverview(() => response)
    expect(screen.getAllByText('Loading dashboard data').length).toBeGreaterThan(0)
    expect(screen.queryByText('FISCALIZATION REQUESTS')).not.toBeInTheDocument()
    resolveOverview(
      json(mockOverview('2026-11-01T00:00:00.000+03:00', '2026-11-18T23:59:59.999+03:00')),
    )
    expect(await screen.findByText('FISCALIZATION REQUESTS')).toBeInTheDocument()
    expect(screen.getByText('2026-11-01 to 2026-11-18')).toBeInTheDocument()
  }, 15_000)

  it('surfaces a gateway HTTP 400 with its existing safe code and request ID', async () => {
    await mountOverview(() =>
      json(
        {
          error: {
            code: 'INVALID_QUERY',
            message: 'Query parameters are invalid.',
            requestId: 'overview-validation-123',
          },
        },
        400,
      ),
    )
    const message = await screen.findByText(
      'Query parameters are invalid. [INVALID_QUERY] Request ID: overview-validation-123',
      {},
      { timeout: 5000 },
    )
    expect(message.closest('[role="alert"]')).toBeInTheDocument()
    expect(screen.queryByText('FISCALIZATION REQUESTS')).not.toBeInTheDocument()
    expect(await screen.findByText('Current service diagnostics')).toBeInTheDocument()
    expect(screen.getByText('Middleware API')).toBeInTheDocument()
  }, 15_000)

  it('keeps a useful HTTP 400 fallback for non-JSON platform errors', async () => {
    await mountOverview(() => new Response('invalid upstream input', { status: 400 }))
    expect(
      await screen.findByText('Dashboard gateway returned HTTP 400.', {}, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(screen.queryByText('invalid upstream input')).not.toBeInTheDocument()
  }, 15_000)

  it('keeps validated zero counts distinct from unavailable register totals and no known writeback outcomes', async () => {
    const fetch = await mountOverview(
      (url) =>
        json(
          mockOverview(url.searchParams.get('createdFrom')!, url.searchParams.get('createdTo')!),
        ),
      '24h',
      '/overview?createdFrom=2020-01-01&createdTo=2020-01-01',
    )
    const total = (await screen.findByText('FISCALIZATION REQUESTS')).closest('.stat-card')!
    expect(within(total as HTMLElement).getByText('0')).toBeInTheDocument()
    expect(
      within(total as HTMLElement).getByText('0 invoice · 0 credit-note requests'),
    ).toBeInTheDocument()
    const register = screen.getByText('TOTAL ZOHO INVOICES').closest('.stat-card')!
    expect(within(register as HTMLElement).getByText('Unavailable')).toBeInTheDocument()
    expect(screen.getByText('No known outcomes')).toBeInTheDocument()
    expect(screen.getByText('No fiscalization requests in this range')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/dashboard/manual-review?page=1&pageSize=1',
      expect.objectContaining({ method: 'GET' }),
    )
  })

  it('shows recent validated data from one history even if aggregate and other history are unavailable', async () => {
    const invoice = {
      ...mockInvoices[0],
      fiscalizationStatus: 'Failed' as const,
      lastError: {
        code: 'device_rejection_40',
        message: 'ZFPLabServer command failed with result code 40.',
      },
      createdAt: '2026-11-18T09:00:00Z',
      updatedAt: '2026-11-18T10:00:00Z',
    }
    await mountOverview(
      () =>
        json({
          availability: 'unavailable',
          generatedAt: invoice.updatedAt,
          reason: 'Aggregate database unavailable',
        }),
      '24h',
      '/overview?createdFrom=2026-11-18&createdTo=2026-11-18',
      {
        '/api/dashboard/invoices': () =>
          json({ page: 1, pageSize: 25, total: 1, items: [invoice] }),
        '/api/dashboard/credit-notes': () => json(null, 503),
      },
    )
    expect(await screen.findByText('Aggregate database unavailable')).toBeVisible()
    expect(await screen.findByText(invoice.documentNumber!)).toBeVisible()
    expect(
      await screen.findByText('ZFPLabServer command failed with result code 40.'),
    ).toBeVisible()
    expect(
      screen.queryByText('Recorded error · detail omitted from this response.'),
    ).not.toBeInTheDocument()
    expect(
      await screen.findByText('Credit-note history unavailable', {}, { timeout: 5000 }),
    ).toBeVisible()
    expect(screen.queryByText('No recent requests in this range')).not.toBeInTheDocument()
    expect(screen.queryByText('FISCALIZATION REQUESTS')).not.toBeInTheDocument()
    expect(screen.getByText('18 Nov 2026, 13:00 EAT')).toBeVisible()
  }, 15_000)

  it('marks retained aggregate and history values stale after a failed refresh', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invoice = { ...mockInvoices[0], createdAt: '2026-11-18T09:00:00Z' }
    let refreshed = false
    await mountOverview(
      (url) =>
        refreshed
          ? json(null, 503)
          : json(
              mockOverview(
                url.searchParams.get('createdFrom')!,
                url.searchParams.get('createdTo')!,
              ),
            ),
      '24h',
      '/overview?createdFrom=2026-11-18&createdTo=2026-11-18',
      {
        '/api/dashboard/invoices': () =>
          refreshed ? json(null, 503) : json({ page: 1, pageSize: 25, total: 1, items: [invoice] }),
      },
      client,
    )
    expect(await screen.findByText(invoice.documentNumber!)).toBeVisible()
    expect(await screen.findByText('FISCALIZATION REQUESTS')).toBeVisible()
    refreshed = true
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['middleware'] })
    })
    expect(await screen.findByText(/Stale aggregate/, {}, { timeout: 5000 })).toBeVisible()
    expect(await screen.findByText('Invoice history is stale')).toBeVisible()
    expect(screen.getByText(invoice.documentNumber!)).toBeVisible()
  }, 15_000)

  it('shows current receipt observation independently of unavailable Gateway service diagnostics', async () => {
    const receipt = {
      state: 'OPEN',
      salesNumber: null,
      vatSubtotals: null,
      checkedAt: '2026-11-18T11:00:00Z',
      device: { connectivity: 'connected', httpStatus: 200, resultCode: 0 },
      error: null,
    }
    await mountOverview(
      (url) =>
        json(
          mockOverview(url.searchParams.get('createdFrom')!, url.searchParams.get('createdTo')!),
        ),
      '24h',
      '/overview?createdFrom=2026-11-18&createdTo=2026-11-18',
      {
        '/api/dashboard/services': () => json(null, 503),
        '/api/device/g03/current-receipt': () => json(receipt),
      },
    )
    await waitFor(() => {
      const row = screen.getByText('G03 current receipt').closest('.api-health-row') as HTMLElement
      expect(within(row).getByText('OPEN')).toBeVisible()
      expect(within(row).getByText('Checked 18 Nov 2026, 14:00 EAT')).toBeVisible()
    })
    expect(await screen.findByText('Data unavailable', {}, { timeout: 5000 })).toBeVisible()
    expect(screen.queryByText('Physical device')).not.toBeInTheDocument()
  }, 15_000)
})
