// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({ role: 'admin' as string | undefined }))
const recoveryApi = vi.hoisted(() => ({
  get: vi.fn(),
  retry: vi.fn(),
  incidentRead: vi.fn(),
}))
vi.mock('@/lib/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: authState.role } }) }))
vi.mock('@/lib/api/client', () => ({
  apiMode: 'api',
  getWritebackRecovery: recoveryApi.get,
  retryWritebackRecovery: recoveryApi.retry,
  getJson: recoveryApi.incidentRead,
  ApiError: class ApiError extends Error {
    status?: number
    code?: string
  },
}))

import { WritebackRecovery } from './WritebackRecovery'
import { OperationalIncidentHistory } from './OperationalIncidentHistory'
import {
  historicalIncidentWithoutDiagnosticEvidence,
  legacyInvoiceFailureIncident,
} from './__fixtures__/phase-3a-operational-incidents.dashboard'

const clients: QueryClient[] = []
const failed = (requestId: string) => ({
  status: 'failed',
  requestId,
  correlationId: 'correlation-17',
  retryCount: 3,
  nextRetryAt: null,
  lastError: { code: 'ZOHO_TIMEOUT', message: 'Zoho timed out.' },
  errorCategory: 'provider_unavailable',
  manualInterventionRequired: true,
  fieldsWritten: ['CU receipt number'],
  remainingFields: ['KRA QR URL'],
})

function mount(kind: 'invoice' | 'credit-note', requestId: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clients.push(client)
  render(
    <QueryClientProvider client={client}>
      <WritebackRecovery kind={kind} requestId={requestId} />
    </QueryClientProvider>,
  )
  return client
}

beforeEach(() => {
  authState.role = 'admin'
  recoveryApi.get.mockReset()
  recoveryApi.retry.mockReset()
})
afterEach(() => {
  cleanup()
  clients.forEach((client) => client.clear())
  clients.length = 0
})

describe('request-specific Zoho writeback recovery', () => {
  it('shows invoice not_eligible distinctly and does not offer recovery', async () => {
    recoveryApi.get.mockResolvedValue({
      status: 'not_eligible',
      requestId: 'invoice-request-ineligible',
      invoiceId: null,
      updatedFields: [],
      reason: 'Fiscal receipt evidence is not confirmed.',
    })
    mount('invoice', 'invoice-request-ineligible')

    expect(await screen.findByText('not eligible')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'No writeback operation is eligible for this request. Fiscal receipt evidence is not confirmed.',
    )
    expect(screen.queryByRole('button', { name: 'Retry Zoho Writeback' })).not.toBeInTheDocument()
  })

  it('shows credit-note pending state and numeric field counters without inventing field names', async () => {
    recoveryApi.get.mockResolvedValue({
      requestId: 'credit-note-request-pending',
      zohoCreditNoteId: 'zoho-credit-note-71',
      fiscalizationStatus: 'RECONCILIATION_REQUIRED',
      status: 'pending',
      creditNoteId: 'zoho-credit-note-71',
      fieldsWritten: 0,
      updatedFields: [],
      errorCategory: null,
      errorDetails: null,
      retryCount: null,
      fieldsRemaining: 6,
      manualInterventionRequired: false,
      lastAttemptAt: null,
      nextRetryAt: null,
    })
    mount('credit-note', 'credit-note-request-pending')

    expect(await screen.findByText('pending')).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(screen.getByText('6')).toBeInTheDocument()
    expect(screen.getAllByText('Not reported').length).toBeGreaterThan(0)
    expect(screen.queryByText('zoho-credit-note-71')).not.toBeInTheDocument()
    expect(recoveryApi.retry).not.toHaveBeenCalled()
  })

  it.each([
    ['invoice', 'invoice-request-31'],
    ['credit-note', 'credit-note-request-32'],
  ] as const)(
    'displays and recovers the %s using its existing request ID',
    async (kind, requestId) => {
      recoveryApi.get
        .mockResolvedValueOnce(failed(requestId))
        .mockResolvedValue({ ...failed(requestId), status: 'succeeded' })
      recoveryApi.retry.mockResolvedValue({ ...failed(requestId), status: 'succeeded' })
      mount(kind, requestId)

      expect(await screen.findByText('failed')).toBeInTheDocument()
      expect(screen.getByText(requestId)).toBeInTheDocument()
      expect(screen.getByText('3')).toBeInTheDocument()
      expect(screen.getByText('provider_unavailable')).toBeInTheDocument()
      expect(screen.getByText('CU receipt number')).toBeInTheDocument()
      expect(screen.getByText('KRA QR URL')).toBeInTheDocument()
      expect(recoveryApi.get).toHaveBeenCalledWith(
        kind,
        requestId,
        expect.anything(),
        expect.anything(),
      )

      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'Retry Zoho Writeback' }))
      const dialog = screen.getByRole('alertdialog', { name: 'Retry Zoho writeback?' })
      expect(dialog).toHaveTextContent(
        'No new fiscalization submission or G03 receipt will be issued',
      )
      expect(dialog).toHaveTextContent('reuse its existing fiscalization evidence')
      await user.click(screen.getByRole('button', { name: 'Confirm retry' }))
      await waitFor(() => expect(recoveryApi.retry).toHaveBeenCalledOnce())
      expect(recoveryApi.retry).toHaveBeenCalledWith(kind, requestId, expect.anything())
      await waitFor(() => expect(recoveryApi.get).toHaveBeenCalledTimes(2))
      expect(await screen.findByText('Zoho writeback has succeeded.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Retry Zoho Writeback' })).not.toBeInTheDocument()
    },
  )

  it('hides recovery from viewers and prevents repeated submissions while a request runs', async () => {
    authState.role = 'viewer'
    recoveryApi.get.mockResolvedValue(failed('invoice-request-33'))
    mount('invoice', 'invoice-request-33')
    await screen.findByText('failed')
    expect(screen.queryByRole('button', { name: 'Retry Zoho Writeback' })).not.toBeInTheDocument()

    authState.role = 'operator'
    cleanup()
    recoveryApi.get
      .mockResolvedValueOnce(failed('invoice-request-34'))
      .mockResolvedValue({ ...failed('invoice-request-34'), status: 'in_progress' })
    let resolveRetry!: (value: unknown) => void
    recoveryApi.retry.mockReturnValue(new Promise((resolve) => (resolveRetry = resolve)))
    mount('invoice', 'invoice-request-34')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Retry Zoho Writeback' }))
    await user.click(screen.getByRole('button', { name: 'Confirm retry' }))
    await waitFor(() => expect(recoveryApi.retry).toHaveBeenCalledOnce())
    expect(screen.getByRole('button', { name: 'Requesting recovery…' })).toBeDisabled()
    resolveRetry({ ...failed('invoice-request-34'), status: 'in_progress' })
    await screen.findByText('in progress')
    expect(screen.queryByRole('button', { name: 'Retry Zoho Writeback' })).not.toBeInTheDocument()
  })

  it('keeps writeback retry eligibility unchanged across absent, open, resolved, projected-malformed and unavailable incident history', async () => {
    const incidentStates = [
      'unresolved',
      'resolved',
      'malformed-optional-projected-to-legacy',
      'endpoint-unavailable',
    ] as const
    type IncidentState = (typeof incidentStates)[number] | 'empty'

    async function retryVisible(
      kind: 'invoice' | 'credit-note',
      requestId: string,
      writebackStatus: 'failed' | 'succeeded',
      state: IncidentState,
    ) {
      cleanup()
      recoveryApi.get.mockReset()
      recoveryApi.retry.mockReset()
      recoveryApi.incidentRead.mockReset()
      recoveryApi.get.mockResolvedValue({ ...failed(requestId), status: writebackStatus })
      if (state === 'endpoint-unavailable')
        recoveryApi.incidentRead.mockRejectedValue(new Error('synthetic unavailable'))
      else {
        const incident =
          state === 'unresolved'
            ? {
                ...legacyInvoiceFailureIncident,
                status: 'open' as const,
                document: {
                  ...legacyInvoiceFailureIncident.document,
                  type: kind === 'invoice' ? ('invoice' as const) : ('credit_note' as const),
                  requestId,
                },
              }
            : state === 'resolved'
              ? {
                  ...historicalIncidentWithoutDiagnosticEvidence,
                  document: {
                    ...historicalIncidentWithoutDiagnosticEvidence.document,
                    type: kind === 'invoice' ? ('invoice' as const) : ('credit_note' as const),
                    requestId,
                  },
                }
              : {
                  ...historicalIncidentWithoutDiagnosticEvidence,
                  status: 'open' as const,
                  document: {
                    ...historicalIncidentWithoutDiagnosticEvidence.document,
                    type: kind === 'invoice' ? ('invoice' as const) : ('credit_note' as const),
                    requestId,
                  },
                }
        recoveryApi.incidentRead.mockResolvedValue({
          page: 1,
          pageSize: 8,
          total: state === 'empty' ? 0 : 1,
          items: state === 'empty' ? [] : [incident],
        })
      }
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      clients.push(client)
      render(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <OperationalIncidentHistory onNavigate={vi.fn()} />
            <WritebackRecovery kind={kind} requestId={requestId} />
          </MemoryRouter>
        </QueryClientProvider>,
      )
      await screen.findByText(writebackStatus)
      if (state === 'endpoint-unavailable') await screen.findByRole('alert')
      else if (state === 'empty') await screen.findByText('No incidents recorded on this page.')
      else await screen.findByText(/Fiscalization failed/)
      const visible = screen.queryByRole('button', { name: 'Retry Zoho Writeback' }) !== null
      expect(recoveryApi.retry).not.toHaveBeenCalled()
      return visible
    }

    for (const kind of ['invoice', 'credit-note'] as const) {
      const requestId = `same-${kind}-request-50`
      const eligibleWithoutIncident = await retryVisible(kind, requestId, 'failed', 'empty')
      expect(eligibleWithoutIncident).toBe(true)
      for (const state of incidentStates) {
        expect(
          await retryVisible(kind, requestId, 'failed', state),
          `${kind} eligible: ${state}`,
        ).toBe(eligibleWithoutIncident)
      }

      const ineligibleWithoutIncident = await retryVisible(kind, requestId, 'succeeded', 'empty')
      expect(ineligibleWithoutIncident).toBe(false)
      for (const state of incidentStates) {
        expect(
          await retryVisible(kind, requestId, 'succeeded', state),
          `${kind} ineligible: ${state}`,
        ).toBe(ineligibleWithoutIncident)
      }
    }
  })

  it.each(['succeeded', 'in_progress'] as const)(
    'does not offer recovery for %s status',
    async (status) => {
      recoveryApi.get.mockResolvedValue({ ...failed('credit-note-request-35'), status })
      mount('credit-note', 'credit-note-request-35')
      await screen.findByText(status.replaceAll('_', ' '))
      expect(screen.queryByRole('button', { name: 'Retry Zoho Writeback' })).not.toBeInTheDocument()
      expect(recoveryApi.retry).not.toHaveBeenCalled()
    },
  )
})
