// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gatewayLog, middlewareLog } from './__fixtures__/operational-logs'
import { documentLogsPath } from './log-navigation'

beforeEach(() => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_DATA_MODE', 'api')
  vi.setSystemTime(new Date('2026-12-02T12:00:00.000Z'))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.resetModules()
})

async function showLogs(fetcher: typeof fetch, start = '/events') {
  vi.stubGlobal('fetch', fetcher)
  const { ApiOperationalLogs } = await import('./ApiOperationalLogs')
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[start]}>
        <Routes>
          <Route
            path="/requests"
            element={<Link to={documentLogsPath(middlewareLog)}>View logs</Link>}
          />
          <Route path="/events" element={<ApiOperationalLogs />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function getParams(input: RequestInfo | URL) {
  return new URL(String(input), 'https://dashboard.example.test').searchParams
}

const emptyPage = { items: [], nextCursor: null }

describe('operational log viewer', () => {
  it('applies service, severity, search and UTC dates in a bounded Dashboard BFF GET', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(emptyPage))
    await showLogs(fetcher)
    expect(await screen.findByText('No operational logs match these filters.')).toBeInTheDocument()
    expect(String(fetcher.mock.calls[0][0])).toMatch(/^\/api\/dashboard\?dashboardResource=logs&/)
    expect(Object.fromEntries(getParams(fetcher.mock.calls[0][0]))).toEqual({
      dashboardResource: 'logs',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-02T23:59:59.999Z',
      limit: '25',
    })
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Service'), 'gateway')
    await user.selectOptions(screen.getByLabelText('Severity'), 'warning')
    await user.type(screen.getByLabelText('Search logs'), 'Upstream timeout')
    fireEvent.change(screen.getByLabelText('From (UTC)'), { target: { value: '2026-11-30' } })
    fireEvent.change(screen.getByLabelText('To (UTC)'), { target: { value: '2026-12-01' } })
    await user.click(screen.getByRole('button', { name: 'Apply log filters' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    const [target, init] = fetcher.mock.calls[1]
    expect(init).toMatchObject({ method: 'GET', credentials: 'same-origin', cache: 'no-store' })
    expect(Object.fromEntries(getParams(target))).toEqual({
      dashboardResource: 'logs',
      service: 'gateway',
      level: 'warning',
      search: 'Upstream timeout',
      from: '2026-11-30T00:00:00.000Z',
      to: '2026-12-01T23:59:59.999Z',
      limit: '25',
    })
    await user.click(await screen.findByRole('button', { name: 'Refresh logs' }))
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[2][0]).toBe(target)
  })

  it('uses opaque cursors, expands detail and switches back to the previous page', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async (input) =>
        Response.json(
          getParams(input).has('cursor')
            ? { items: [gatewayLog], nextCursor: null }
            : { items: [middlewareLog], nextCursor: 'cursor.A' },
        ),
      )
    await showLogs(fetcher)
    const user = userEvent.setup()
    const message = await screen.findByText(middlewareLog.message)
    expect(message.closest('details')).not.toHaveAttribute('open')
    await user.click(message)
    expect(message.closest('details')).toHaveAttribute('open')
    expect(screen.getByText(middlewareLog.errorCode)).toBeVisible()
    expect(screen.getByText('Stack trace')).toBeVisible()
    expect(screen.getByText('Metadata')).toBeVisible()
    const copy = vi.spyOn(navigator.clipboard, 'writeText')
    await user.click(screen.getByRole('button', { name: 'Copy log entry' }))
    expect(copy).toHaveBeenCalledOnce()
    expect(JSON.parse(copy.mock.calls[0][0])).toEqual(middlewareLog)
    await user.click(screen.getByRole('button', { name: 'Next log page' }))
    const startup = await screen.findByText(gatewayLog.message)
    await user.click(startup)
    expect(screen.getByText('Page 2')).toBeVisible()
    expect(screen.queryByText('Stack trace')).not.toBeInTheDocument()
    expect(screen.queryByText('Metadata')).not.toBeInTheDocument()
    expect(getParams(fetcher.mock.calls.at(-1)![0]).get('cursor')).toBe('cursor.A')
    await user.click(screen.getByRole('button', { name: 'Previous log page' }))
    expect(await screen.findByText(middlewareLog.message)).toBeVisible()
  })

  it('carries known request and document identifiers from document navigation', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(emptyPage))
    await showLogs(fetcher, '/requests')
    await userEvent.click(screen.getByRole('link', { name: 'View logs' }))
    expect(await screen.findByText(middlewareLog.requestId)).toBeVisible()
    expect(screen.getByText(middlewareLog.zohoDocumentId)).toBeVisible()
    const params = getParams(fetcher.mock.calls[0][0])
    expect(Object.fromEntries(params)).toMatchObject({
      requestId: middlewareLog.requestId,
      zohoDocumentId: middlewareLog.zohoDocumentId,
      correlationId: middlewareLog.correlationId,
      documentType: 'credit_note',
      documentNumber: middlewareLog.documentNumber,
    })
    await userEvent.click(screen.getByRole('link', { name: 'Clear document filters' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    expect(getParams(fetcher.mock.calls[1][0]).has('requestId')).toBe(false)
  })

  it('exports just the currently loaded filtered log page as JSON', async () => {
    const blobUrl = 'blob:https://dashboard.example.test/test'
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => blobUrl)
    const revokeObjectURL = vi.fn()
    const originalURL = URL
    vi.stubGlobal(
      'URL',
      class extends originalURL {
        static createObjectURL = createObjectURL
        static revokeObjectURL = revokeObjectURL
      },
    )
    const downloads: { href: string; download: string }[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push({ href: this.href, download: this.download })
    })
    await showLogs(
      vi
        .fn<typeof fetch>()
        .mockImplementation(async () =>
          Response.json({ items: [gatewayLog], nextCursor: 'more-pages' }),
        ),
    )
    expect(await screen.findByText(gatewayLog.message)).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Export loaded logs' }))
    expect(downloads).toEqual([{ href: blobUrl, download: 'dashboard-operational-logs.json' }])
    const [blob] = createObjectURL.mock.calls[0]
    expect(blob.type).toBe('application/json')
    const json = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsText(blob)
    })
    expect(JSON.parse(json)).toEqual([gatewayLog])
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith(blobUrl))
  })

  it.each([404, 501, 503])('shows unavailable for HTTP %i capability gaps', async (status) => {
    await showLogs(
      vi
        .fn<typeof fetch>()
        .mockImplementation(async () =>
          Response.json({ error: { code: 'LOGS_UNAVAILABLE' } }, { status }),
        ),
    )
    expect(
      await screen.findByText('Operational logs are unavailable through the Gateway.'),
    ).toBeVisible()
  })

  it.each(['http', 'malformed', 'network'])(
    'shows a distinct error for %s failures',
    async (failure) => {
      const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => {
        if (failure === 'network') throw new Error('Fixture network failure')
        return failure === 'http'
          ? Response.json({ error: { code: 'UPSTREAM_TIMEOUT' } }, { status: 504 })
          : Response.json({
              items: [{ message: 'missing timestamp and service' }],
              nextCursor: null,
            })
      })
      await showLogs(fetcher)
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load operational logs.')
      expect(screen.getByRole('button', { name: 'Export loaded logs' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Refresh logs' })).toBeEnabled()
    },
  )
})
