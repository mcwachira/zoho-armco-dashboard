// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ManualReconciliation } from './ManualReconciliation'
import { OperationalIncidentHistory } from './OperationalIncidentHistory'
import {
  legacyInvoiceFailureIncident,
  historicalIncidentWithoutDiagnosticEvidence,
} from './__fixtures__/phase-3a-operational-incidents.dashboard'
import type { ManualReconciliationResult } from './manual-reconciliation-contract'

const { reconcile, toast, incidentRead } = vi.hoisted(() => ({
  reconcile: vi.fn(),
  incidentRead: vi.fn(),
  toast: { warning: vi.fn(), success: vi.fn(), info: vi.fn(), error: vi.fn() },
}))
vi.mock('@/lib/api/client', () => ({
  apiMode: 'api',
  reconcileFiscalization: reconcile,
  getJson: incidentRead,
  ApiError: class ApiError extends Error {
    status?: number
    code?: string
  },
}))
vi.mock('@/lib/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'operator' } }) }))
vi.mock('sonner', () => ({ toast }))

const request = {
  documentType: 'credit_note' as const,
  requestId: 'internal-credit-request-17',
  fiscalizationStatus: 'RECONCILIATION REQUIRED',
}
const unresolved = {
  requestId: request.requestId,
  documentType: request.documentType,
  confirmedReceiptEvidence: false,
  writebackStatus: 'not_attempted',
  message: 'The device journal did not establish a matching receipt.',
} satisfies ManualReconciliationResult

describe('manual reconciliation action', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('blocks repeated submissions and reports the unresolved fixture while refreshing views', async () => {
    const client = new QueryClient()
    const invalidation = vi.spyOn(client, 'invalidateQueries')
    let resolve!: (result: ManualReconciliationResult) => void
    reconcile.mockReturnValue(new Promise((callback) => (resolve = callback)))
    render(
      <QueryClientProvider client={client}>
        <ManualReconciliation request={request} />
        <ManualReconciliation request={request} />
      </QueryClientProvider>,
    )
    const buttons = screen.getAllByRole('button', { name: 'Reconcile' })
    fireEvent.click(buttons[0])
    fireEvent.click(buttons[1])
    await waitFor(() => expect(buttons[1]).toBeDisabled())
    expect(reconcile).toHaveBeenCalledOnce()
    expect(reconcile).toHaveBeenCalledWith('credit-note', request.requestId, expect.any(Object))
    resolve(unresolved)
    await waitFor(() => {
      expect(toast.warning).toHaveBeenCalledWith('Receipt evidence remains unconfirmed', {
        description: unresolved.message,
      })
      expect(invalidation).toHaveBeenCalled()
    })
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('links confirmed evidence to existing writeback recovery and never submits reconciliation', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ManualReconciliation
            request={{
              ...request,
              fiscalizationStatus: 'COMPLETED',
              confirmedReceiptEvidence: true,
              writebackStatus: 'failed',
            }}
            linkWriteback
          />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByRole('link', { name: 'Zoho writeback recovery' })).toHaveAttribute(
      'href',
      '/requests?kind=credit_note&id=internal-credit-request-17',
    )
    expect(screen.queryByRole('button', { name: 'Reconcile' })).not.toBeInTheDocument()
    expect(reconcile).not.toHaveBeenCalled()
  })

  it('keeps reconciliation available for a reconciliation-required request with projected receipt evidence', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManualReconciliation
          request={{
            ...request,
            confirmedReceiptEvidence: true,
            writebackStatus: 'failed',
          }}
          linkWriteback
        />
      </QueryClientProvider>,
    )
    expect(screen.getByRole('button', { name: 'Reconcile' })).toBeEnabled()
  })

  it('keeps reconciliation eligibility unchanged across absent, open, resolved, projected-malformed and unavailable incident history', async () => {
    const incidentStates = [
      'unresolved',
      'resolved',
      'malformed-optional-projected-to-legacy',
      'endpoint-unavailable',
    ] as const
    type IncidentState = (typeof incidentStates)[number] | 'empty'

    async function reconciliationVisible(
      documentType: 'invoice' | 'credit_note',
      eligible: boolean,
      state: IncidentState,
    ) {
      cleanup()
      incidentRead.mockReset()
      const requestId = `same-${documentType}-request-49`
      const requestState = {
        ...request,
        documentType,
        requestId,
        fiscalizationStatus: eligible ? 'RECONCILIATION REQUIRED' : 'COMPLETED',
        reconciliationStatus: eligible ? 'required' : 'not_required',
        confirmedReceiptEvidence: true,
        writebackStatus: 'failed',
      }
      if (state === 'endpoint-unavailable')
        incidentRead.mockRejectedValue(new Error('synthetic unavailable'))
      else {
        const incident =
          state === 'unresolved'
            ? {
                ...legacyInvoiceFailureIncident,
                status: 'open' as const,
                document: {
                  ...legacyInvoiceFailureIncident.document,
                  type: documentType,
                  requestId,
                },
              }
            : state === 'resolved'
              ? {
                  ...historicalIncidentWithoutDiagnosticEvidence,
                  document: {
                    ...historicalIncidentWithoutDiagnosticEvidence.document,
                    type: documentType,
                    requestId,
                  },
                }
              : {
                  ...historicalIncidentWithoutDiagnosticEvidence,
                  status: 'open' as const,
                  document: {
                    ...historicalIncidentWithoutDiagnosticEvidence.document,
                    type: documentType,
                    requestId,
                  },
                }
        incidentRead.mockResolvedValue({
          page: 1,
          pageSize: 8,
          total: state === 'empty' ? 0 : 1,
          items: state === 'empty' ? [] : [incident],
        })
      }
      render(
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <MemoryRouter>
            <ManualReconciliation request={requestState} />
            <OperationalIncidentHistory onNavigate={vi.fn()} />
          </MemoryRouter>
        </QueryClientProvider>,
      )
      if (state === 'endpoint-unavailable') {
        await screen.findByRole('alert')
      } else if (state === 'empty') {
        await screen.findByText('No incidents recorded on this page.')
      } else {
        await screen.findByText(/Fiscalization failed/)
      }
      const button = screen.queryByRole('button', { name: 'Reconcile' })
      const visibleAndEnabled = Boolean(button && !button.hasAttribute('disabled'))
      expect(reconcile).not.toHaveBeenCalled()
      return visibleAndEnabled
    }

    for (const documentType of ['invoice', 'credit_note'] as const) {
      for (const eligible of [true, false]) {
        const withoutIncident = await reconciliationVisible(documentType, eligible, 'empty')
        expect(withoutIncident).toBe(eligible)
        for (const state of incidentStates) {
          expect(
            await reconciliationVisible(documentType, eligible, state),
            `${documentType} / ${eligible ? 'eligible' : 'ineligible'} / ${state}`,
          ).toBe(withoutIncident)
        }
      }
    }
  })

  it.each([
    {
      kind: 'invoice',
      requestId: 'internal-invoice-request-18',
      message: 'The available evidence did not establish a receipt for this request.',
    },
    {
      kind: 'credit_note',
      requestId: '60b5096e-9c4b-49cf-80cf-facde401e34a',
      message: 'CN031210 has no persisted receipt evidence for writeback.',
    },
    {
      kind: 'credit_note',
      requestId: 'aeb8fb93-9743-4bac-aaf2-527c9efbfa48',
      message: 'CN031211 has no persisted receipt evidence for writeback.',
    },
  ] as const)(
    'submits the existing $kind request ID even when receipt evidence is absent',
    async ({ kind, requestId, message }) => {
      const response: ManualReconciliationResult = {
        requestId,
        documentType: kind,
        confirmedReceiptEvidence: false,
        writebackStatus: 'not_attempted',
        message,
      }
      reconcile.mockResolvedValue(response)
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ManualReconciliation
            request={{
              documentType: kind,
              requestId,
              fiscalizationStatus: 'RECONCILIATION_REQUIRED',
            }}
          />
        </QueryClientProvider>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Reconcile' }))
      await waitFor(() =>
        expect(toast.warning).toHaveBeenCalledWith('Receipt evidence remains unconfirmed', {
          description: response.message,
        }),
      )
      expect(reconcile).toHaveBeenCalledWith(
        kind === 'invoice' ? 'invoice' : 'credit-note',
        requestId,
        expect.any(Object),
      )
    },
  )

  it.each([
    ['succeeded', 'Zoho writeback completed', 'success'],
    ['pending', 'Receipt evidence confirmed. Zoho writeback pending.', 'info'],
    ['in_progress', 'Receipt evidence confirmed. Zoho writeback pending.', 'info'],
    ['failed', 'Receipt evidence confirmed. Zoho writeback failed.', 'warning'],
    [
      'outcome_unknown',
      'Receipt evidence confirmed. Zoho writeback outcome is unknown.',
      'warning',
    ],
  ] as const)(
    'displays the actual message for %s writeback outcomes',
    async (writebackStatus, title, toastType) => {
      const response: ManualReconciliationResult = {
        requestId: request.requestId,
        documentType: request.documentType,
        confirmedReceiptEvidence: true,
        writebackStatus,
        message: `Middleware result for ${writebackStatus}.`,
      }
      reconcile.mockResolvedValue(response)
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ManualReconciliation request={request} />
        </QueryClientProvider>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Reconcile' }))
      await waitFor(() =>
        expect(toast[toastType]).toHaveBeenCalledWith(title, {
          description: response.message,
        }),
      )
    },
  )

  it('shows gateway failures without implying completion', async () => {
    reconcile.mockRejectedValue(new Error('The gateway does not expose reconciliation.'))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManualReconciliation request={request} />
      </QueryClientProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reconcile' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('The gateway does not expose reconciliation.'),
    )
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('does not retry an uncertain timeout mutation automatically', async () => {
    reconcile.mockRejectedValue(
      new Error('The reconciliation request timed out. Refresh the request status.'),
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManualReconciliation request={request} />
      </QueryClientProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reconcile' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'The reconciliation request timed out. Refresh the request status.',
      ),
    )
    expect(reconcile).toHaveBeenCalledOnce()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
