import { describe, expect, it } from 'vitest'
import {
  dashboardEventsPageSchema,
  projectWritebackOperationsPage,
  writebackOperationsUpstreamPageSchema,
} from './operation-contracts'

const writeback = {
  writebackId: 'writeback-test-1',
  documentType: 'credit_note',
  documentId: 'zoho-credit-note-test-1',
  requestId: null,
  status: 'failed',
  errorCategory: null,
  retryCount: 1,
  providerExchangeCount: 2,
  nextRetryAt: null,
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
  completedAt: null,
}

describe('operational response contracts', () => {
  it('accepts events with nullable identifiers, structured metadata, and pagination', () => {
    expect(
      dashboardEventsPageSchema.safeParse({
        page: 1,
        pageSize: 25,
        total: 1,
        items: [
          {
            eventId: 'event-1',
            eventType: 'attempt_failed',
            timestamp: '2026-11-20T10:00:00.000Z',
            documentType: null,
            documentId: null,
            requestId: null,
            message: 'Attempt failed.',
            metadata: { attempts: [1, 2], details: { verified: false } },
          },
        ],
      }).success,
    ).toBe(true)
    expect(
      dashboardEventsPageSchema.safeParse({ page: 1, pageSize: 25, total: 0, items: [] }).success,
    ).toBe(true)
    expect(
      dashboardEventsPageSchema.safeParse({
        page: 1,
        pageSize: 25,
        total: 1,
        items: [{ eventId: 'event-1' }],
      }).success,
    ).toBe(false)
  })

  it('accepts older writeback rows and nullable or optional extended DTO fields', () => {
    expect(
      writebackOperationsUpstreamPageSchema.safeParse({
        page: 1,
        pageSize: 1,
        total: 1,
        items: [writeback],
      }).success,
    ).toBe(true)
    expect(
      writebackOperationsUpstreamPageSchema.safeParse({
        page: 1,
        pageSize: 1,
        total: 1,
        items: [
          {
            ...writeback,
            metrics: null,
            errorDetails: null,
            fieldsWritten: null,
            fieldsRemaining: ['CU receipt number'],
            manualInterventionRequired: null,
          },
        ],
      }).success,
    ).toBe(true)
    expect(
      writebackOperationsUpstreamPageSchema.safeParse({
        page: 1,
        pageSize: 1,
        total: 1,
        items: [{ ...writeback, fieldsRemaining: 'CU receipt number' }],
      }).success,
    ).toBe(false)
  })

  it('accepts production numeric field counts and nullable counters without coercion', () => {
    const parsed = projectWritebackOperationsPage({
      page: 1,
      pageSize: 25,
      total: 2,
      items: [
        {
          ...writeback,
          documentType: 'invoice',
          status: 'succeeded',
          retryCount: 0,
          providerExchangeCount: null,
          fieldsWritten: 6,
          fieldsRemaining: 0,
          manualInterventionRequired: false,
        },
        {
          ...writeback,
          writebackId: 'writeback-test-2',
          retryCount: null,
          providerExchangeCount: 1,
          fieldsWritten: 6,
          fieldsRemaining: 0,
          manualInterventionRequired: false,
        },
      ],
    })

    expect(
      parsed.items.map(
        ({
          retryCount,
          providerExchangeCount,
          fieldsWrittenCount,
          fieldsRemainingCount,
          fieldsWritten,
          fieldsRemaining,
        }) => [
          retryCount,
          providerExchangeCount,
          fieldsWrittenCount,
          fieldsRemainingCount,
          fieldsWritten,
          fieldsRemaining,
        ],
      ),
    ).toEqual([
      [0, null, 6, 0, null, null],
      [null, 1, 6, 0, null, null],
    ])
  })

  it('continues accepting historical field-name arrays without inventing counts', () => {
    const parsed = projectWritebackOperationsPage({
      page: 1,
      pageSize: 1,
      total: 1,
      items: [
        {
          ...writeback,
          fieldsWritten: ['CU receipt number'],
          fieldsRemaining: ['KRA QR URL'],
        },
      ],
    })

    expect(parsed.items[0]?.fieldsWritten).toEqual(['CU receipt number'])
    expect(parsed.items[0]?.fieldsRemaining).toEqual(['KRA QR URL'])
    expect(parsed.items[0]?.fieldsWrittenCount).toBeNull()
    expect(parsed.items[0]?.fieldsRemainingCount).toBeNull()
  })

  it('rejects malformed numeric field counts and preserves zero as a real count', () => {
    const envelope = { page: 1, pageSize: 1, total: 1, items: [writeback] }
    expect(
      writebackOperationsUpstreamPageSchema.safeParse({
        ...envelope,
        items: [{ ...writeback, fieldsWritten: -1 }],
      }).success,
    ).toBe(false)
    expect(
      writebackOperationsUpstreamPageSchema.safeParse({
        ...envelope,
        items: [{ ...writeback, fieldsRemaining: '0' }],
      }).success,
    ).toBe(false)
    expect(
      projectWritebackOperationsPage({
        ...envelope,
        items: [{ ...writeback, fieldsWritten: 0, fieldsRemaining: 0 }],
      }).items[0],
    ).toMatchObject({
      fieldsWrittenCount: 0,
      fieldsRemainingCount: 0,
      fieldsWritten: null,
      fieldsRemaining: null,
    })
  })

  it('redacts sensitive error detail and category values before browser projection', () => {
    const sentinel = 'SYNTHETIC_SECRET_VALUE_abc123'
    const projected = projectWritebackOperationsPage({
      page: 1,
      pageSize: 1,
      total: 1,
      items: [
        {
          ...writeback,
          errorCategory: `password: ${sentinel}`,
          errorDetails: `Authorization: Bearer ${sentinel}`,
        },
      ],
    })

    expect(projected.items[0]?.errorCategory).toBe('[redacted]')
    expect(projected.items[0]?.errorDetails).toBe('[redacted]')
    expect(JSON.stringify(projected)).not.toContain(sentinel)
  })

  it('does not expose unverified metrics payloads or misclassify unsupported document types', () => {
    const projected = projectWritebackOperationsPage({
      page: 1,
      pageSize: 1,
      total: 1,
      items: [
        {
          ...writeback,
          metrics: { arbitraryProviderData: 'SYNTHETIC_PRIVATE_SENTINEL' },
        },
      ],
    })

    expect(projected.items[0]?.documentType).toBe('credit_note')
    expect('metrics' in projected.items[0]!).toBe(false)
    expect(JSON.stringify(projected)).not.toContain('SYNTHETIC_PRIVATE_SENTINEL')
    expect(
      writebackOperationsUpstreamPageSchema.safeParse({
        page: 1,
        pageSize: 1,
        total: 1,
        items: [{ ...writeback, documentType: 'unknown_document' }],
      }).success,
    ).toBe(false)
  })
})
