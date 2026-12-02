// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { operationalIncidentsPage, type OperationalIncident } from './notification-contracts'

const detectedAt = '2026-12-02T10:00:00Z'
const stuckReceipt: OperationalIncident = {
  id: 'incident-receipt-fixture',
  type: 'stuck_receipt',
  status: 'open',
  detectedAt,
  device: 'Tremol G03',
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
  errorCode: 'FIXTURE_FAILURE',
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
    expect(within(stuckRecord).getByText('Tremol G03')).toBeVisible()
    expect(within(stuckRecord).queryByRole('link')).not.toBeInTheDocument()

    const invoice = screen.getByText('Invoice INV-FIXTURE')
    await userEvent.click(invoice)
    const invoiceRecord = within(invoice.closest('details')!)
    expect(invoiceRecord.getByText('Fixture delivery error')).toBeVisible()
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
    expect(fetcher).toHaveBeenCalledOnce()
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      '/api/dashboard?dashboardResource=operational-incidents&page=1&pageSize=8',
    )
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe('GET')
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
    expect(await screen.findByText('Operational email history is unavailable.')).toBeVisible()
    expect(fetcher.mock.calls[1]?.[0]).toContain('page=2')
  })

  it('handles disabled history independently from mock data and prompts refresh on read errors', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async () => Response.json({}, { status: 500 }))
      .mockImplementationOnce(async () => Response.json({ ...page, total: 0, items: [] }))
    await mountHistory(fetcher)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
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
