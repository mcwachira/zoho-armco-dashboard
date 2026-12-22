// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gatewayLog, middlewareLog } from './__fixtures__/operational-logs'
import { phase2bWireFixtures as wire } from './__fixtures__/phase-2b-dashboard-diagnostics'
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

function readBlob(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsText(blob)
  })
}

describe('operational log viewer', () => {
  it.each([
    ['Error', wire.emittedInfoDerivedErrorLogEntry],
    ['Warning', wire.emittedInfoDerivedWarningLogEntry],
  ] as const)('presents %s severity alongside the emitted level', async (severity, entry) => {
    await showLogs(async () => Response.json({ items: [entry], nextCursor: null }))
    const message = await screen.findByText(entry.message)
    const summary = within(message.closest('summary')!)
    expect(summary.getByText(severity)).toBeVisible()
    expect(summary.getByText('Emitted Info')).toBeVisible()
    expect(screen.getByText(entry.metadata.finalCommandOutcome)).not.toBeVisible()
    await userEvent.click(message)
    expect(screen.getByText(entry.metadata.finalCommandOutcome)).toBeVisible()
    expect(screen.getByText(entry.requestId)).toBeVisible()
  })

  it('uses emitted severity for legacy and invalid operational severity entries', async () => {
    await showLogs(async () =>
      Response.json({
        items: [
          wire.legacyOperationalLogEntry,
          {
            ...wire.emittedInfoDerivedWarningLogEntry,
            metadata: { operationalSeverity: 'critical' },
          },
        ],
        nextCursor: null,
      }),
    )
    const legacy = await screen.findByText(wire.legacyOperationalLogEntry.message)
    const invalid = screen.getByText(wire.emittedInfoDerivedWarningLogEntry.message)
    expect(within(legacy.closest('summary')!).getByText('Error')).toBeVisible()
    expect(within(invalid.closest('summary')!).getByText('Info')).toBeVisible()
    expect(screen.queryByText('critical')).not.toBeInTheDocument()
  })

  it('shows approved command, item and nested device evidence, preserving zero and false', async () => {
    const page = wire.paginatedOperationalLogResponse
    const [entry] = page.items
    const metadata = {
      ...entry.metadata,
      articleOrdinal: 3,
      sourceLineId: 'line-3',
      vatClass: 'A',
      FPLibErrorCode: 'library-40',
      FPException: 'Synthetic device exception',
      STE1: 'status-one',
      STE2: 'status-two',
      commandDurationMs: 0,
      transportInvoked: false,
      deviceError: { message: 'Nested exception', fpLibErrorCode: 'nested-library-code' },
    }
    await showLogs(async () => Response.json({ ...page, items: [{ ...entry, metadata }] }))
    await userEvent.click(await screen.findByText(entry.message))
    for (const [label, expected] of Object.entries({
      Command: metadata.commandName,
      'Execution stage': metadata.executionStage,
      'Device result code': '40',
      'Attempt number': '1',
      'Item position': '3',
      'Source line ID': 'line-3',
      'VAT class': 'A',
      FPException: metadata.FPException,
      STE1: metadata.STE1,
      STE2: metadata.STE2,
      'Command duration (ms)': '0',
      'Transport invoked': 'No',
    })) {
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent(expected)
    }
    expect(screen.getAllByText('FPLibErrorCode')).toHaveLength(2)
    expect(screen.getByText(metadata.FPLibErrorCode)).toBeVisible()
    expect(screen.getByText(metadata.deviceError.fpLibErrorCode)).toBeVisible()
    expect(screen.getByText(metadata.deviceError.message)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Next log page' })).toBeEnabled()
  })

  it('uses the same protected projection for the screen, clipboard and export', async () => {
    const user = userEvent.setup()
    const copy = vi.spyOn(navigator.clipboard, 'writeText')
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:test')
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = createObjectURL
        static revokeObjectURL = vi.fn()
      },
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const entry = {
      ...wire.emittedInfoDerivedErrorLogEntry,
      correlationId: 'P123456789X',
      stackTrace: 'Authorization: Bearer secret-stack',
      errorDetails: { rawResponse: 'unapproved-payload' },
      metadata: {
        ...wire.emittedInfoDerivedErrorLogEntry.metadata,
        exceptionMessage: 'Bearer secret-token',
        deviceError: { ste1: 'device-status', rawResponse: 'unapproved-nested' },
        rawPayload: 'unapproved-provider',
      },
    }
    await showLogs(
      async () => Response.json({ items: [entry], nextCursor: null }),
      '/events?logRequestId=P987654321X',
    )
    await user.click(await screen.findByText(entry.message))
    const sensitive = /P\d{9}X|secret-|unapproved-/
    expect(document.body.textContent).not.toMatch(sensitive)
    expect(screen.getByText('device-status')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Copy log entry' }))
    await user.click(screen.getByRole('button', { name: 'Export loaded logs' }))
    const copied = copy.mock.calls[0][0]
    const exported = await readBlob(createObjectURL.mock.calls[0][0])
    expect(copied).not.toMatch(sensitive)
    expect(exported).not.toMatch(sensitive)
    expect(JSON.parse(copied)).toMatchObject({
      level: 'info',
      metadata: {
        operationalSeverity: 'error',
        parsedDeviceResultCode: 40,
        deviceError: { ste1: 'device-status' },
      },
    })
    expect(JSON.parse(exported)).toEqual([JSON.parse(copied)])
  })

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
    const json = await readBlob(blob)
    expect(JSON.parse(json)).toEqual([gatewayLog])
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith(blobUrl))
  })

  it.each([404, 501, 503])('identifies HTTP %i as an unavailable endpoint', async (status) => {
    await showLogs(
      vi
        .fn<typeof fetch>()
        .mockImplementation(async () =>
          Response.json({ error: { code: 'LOGS_UNAVAILABLE' } }, { status }),
        ),
    )
    expect(
      await screen.findByText(
        'The operational logs endpoint is not available through the Gateway yet.',
      ),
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

  it('keeps a generic upstream 503 distinct from an unavailable logs endpoint', async () => {
    await showLogs(
      vi
        .fn<typeof fetch>()
        .mockImplementation(async () =>
          Response.json({ error: { code: 'UPSTREAM_UNAVAILABLE' } }, { status: 503 }),
        ),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load operational logs.')
    expect(screen.queryByText(/endpoint is not available/)).not.toBeInTheDocument()
    expect(screen.queryByText('No operational logs match these filters.')).not.toBeInTheDocument()
  })
})
