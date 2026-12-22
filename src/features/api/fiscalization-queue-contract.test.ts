import { describe, expect, it } from 'vitest'
import phase7aFixture from './__fixtures__/fiscalization-queue-response.json'
import {
  fiscalizationQueuePageSchema,
  fiscalizationQueueQuerySchema,
} from './fiscalization-queue-contract'

const fixture: unknown = phase7aFixture

function emptyQueue() {
  return {
    snapshotAt: '2026-12-21T08:00:00.000Z',
    coverage: 'DURABLE_QUEUE_ONLY_LEGACY_DIRECT_PATHS_MAY_NOT_APPEAR',
    workerAvailability: 'UNKNOWN',
    currentlyExecuting: null,
    counts: {
      total: 0,
      pendingInvoices: 0,
      pendingCreditNotes: 0,
      claimed: 0,
      executionInProgressOrUncertain: 0,
    },
    page: 1,
    pageSize: 20,
    totalPages: 0,
    items: [],
  }
}

describe('fiscalization queue API contract', () => {
  it('accepts the authoritative synthetic Phase 7A response', () => {
    expect(fiscalizationQueuePageSchema.parse(fixture)).toMatchObject({
      workerAvailability: 'UNKNOWN',
      currentlyExecuting: null,
      items: [{ queueState: 'PENDING', queuePosition: null, waitingSeconds: 60 }],
    })
  })

  it('distinguishes a valid empty durable queue', () => {
    expect(fiscalizationQueuePageSchema.parse(emptyQueue()).counts.total).toBe(0)
  })

  it.each([
    [
      'missing required field',
      Object.fromEntries(Object.entries(emptyQueue()).filter(([key]) => key !== 'counts')),
    ],
    ['negative summary', { ...emptyQueue(), counts: { ...emptyQueue().counts, total: -1 } }],
    [
      'invalid queue state',
      {
        ...(fixture as object),
        items: [{ ...(fixture as { items: object[] }).items[0], queueState: 'FAILED' }],
      },
    ],
    [
      'invalid document type',
      {
        ...(fixture as object),
        items: [{ ...(fixture as { items: object[] }).items[0], documentType: 'receipt' }],
      },
    ],
    ['invalid timestamp', { ...(fixture as object), snapshotAt: 'tomorrow' }],
    [
      'unreported queue position',
      {
        ...(fixture as object),
        items: [{ ...(fixture as { items: object[] }).items[0], queuePosition: 1 }],
      },
    ],
    [
      'unexpected sensitive field',
      {
        ...(fixture as object),
        items: [
          { ...(fixture as { items: object[] }).items[0], customerPin: 'sensitive-sentinel' },
        ],
      },
    ],
  ])('rejects %s', (_name, value) => {
    expect(fiscalizationQueuePageSchema.safeParse(value).success).toBe(false)
  })

  it('bounds and strictly validates pagination', () => {
    expect(fiscalizationQueueQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 })
    for (const value of [
      { page: 0 },
      { page: 101 },
      { page: 1.5 },
      { pageSize: 21 },
      { page: 1, pageSize: 1, status: 'PENDING' },
    ])
      expect(fiscalizationQueueQuerySchema.safeParse(value).success).toBe(false)
  })
})
