// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ManualReconciliation } from './ManualReconciliation'
import type { ManualReconciliationResult } from './manual-reconciliation-contract'

const { reconcile, toast } = vi.hoisted(() => ({
  reconcile: vi.fn(),
  toast: { warning: vi.fn(), success: vi.fn(), info: vi.fn(), error: vi.fn() },
}))
vi.mock('@/lib/api/client', () => ({ apiMode: 'api', reconcileFiscalization: reconcile }))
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
            request={{ ...request, confirmedReceiptEvidence: true, writebackStatus: 'failed' }}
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
})
