import { describe, expect, it } from 'vitest'
import { fiscalizationStatusPresentation } from './fiscalization-status-presentation'

describe('fiscalizationStatusPresentation', () => {
  it('keeps a pending request pending when a stale historical error is present', () => {
    const result = fiscalizationStatusPresentation({
      status: 'Pending',
      attemptCount: 0,
      errorCode: 'OLD_DEVICE_ERROR',
      hasFailureEvidence: true,
    })

    expect(result.classification).toBe('pending')
    expect(result.failureState).toBeUndefined()
    expect(result.shouldShowFailureHeading).toBe(false)
    expect(result.message).toContain('Fiscalization is pending.')
  })

  it('keeps an explicit pre-execution blocker blocked even with zero attempts', () => {
    const result = fiscalizationStatusPresentation({
      status: 'Pending',
      attemptCount: 0,
      errorCode: 'PRE_EXECUTION_BLOCKED',
      hasFailureEvidence: true,
    })

    expect(result.classification).toBe('blocked')
    expect(result.failureState).toBe('blocked')
    expect(result.shouldShowFailureHeading).toBe(true)
  })

  it('does not turn a succeeded request into a failure due to historical errors', () => {
    const result = fiscalizationStatusPresentation({
      status: 'Succeeded',
      attemptCount: 3,
      hasFailureEvidence: true,
      receiptConfirmed: true,
    })

    expect(result.classification).toBe('succeeded')
    expect(result.failureState).toBeUndefined()
    expect(result.message).toContain('receipt evidence is confirmed')
  })

  it('does not let a stale pre-execution error override a succeeded request', () => {
    const result = fiscalizationStatusPresentation({
      status: 'Succeeded',
      errorCode: 'PRE_EXECUTION_BLOCKED',
      hasFailureEvidence: true,
      receiptConfirmed: true,
    })

    expect(result.classification).toBe('succeeded')
    expect(result.failureState).toBeUndefined()
  })

  it('keeps an unknown receipt outcome distinct from definite failure', () => {
    const result = fiscalizationStatusPresentation({
      status: 'OutcomeUnknown',
      attemptCount: 1,
    })

    expect(result.classification).toBe('outcome_unknown')
    expect(result.failureState).toBe('unknown')
    expect(result.axes.receipt).toBe('uncertain')
  })

  it('reports a failed request without inventing a reason', () => {
    const result = fiscalizationStatusPresentation({ status: 'Failed', hasFailureEvidence: false })

    expect(result.classification).toBe('failed')
    expect(result.message).toBe(
      'Fiscalization failed, but the Middleware did not provide a failure reason.',
    )
  })

  it('keeps writeback failure separate when receipt issuance is confirmed', () => {
    const result = fiscalizationStatusPresentation({
      status: 'Succeeded',
      receiptConfirmed: true,
      writebackStatus: 'failed',
    })

    expect(result.classification).toBe('writeback_failed')
    expect(result.failureState).toBeUndefined()
    expect(result.axes.fiscalization).toBe('Succeeded')
    expect(result.axes.receipt).toBe('confirmed')
    expect(result.axes.writeback).toBe('failed')
    expect(result.message).toContain('existing writeback recovery')
  })

  it('preserves transmission, reconciliation, writeback and queue axes independently', () => {
    const result = fiscalizationStatusPresentation({
      status: 'Pending',
      transmissionStatus: null,
      reconciliationStatus: 'pending',
      writebackStatus: 'not_attempted',
      queueStatus: 'EXECUTING',
    })

    expect(result.axes).toEqual({
      fiscalization: 'Pending',
      receipt: 'not_confirmed',
      transmission: null,
      reconciliation: 'pending',
      writeback: 'not_attempted',
      queue: 'EXECUTING',
    })
    expect(result.classification).toBe('pending')
  })

  it.each(['Ready', 'Queued', 'Accepted', 'awaiting_execution'])(
    'classifies %s as waiting for execution',
    (status) => {
      const result = fiscalizationStatusPresentation({ status })
      expect(result.classification).toBe('queued')
      expect(result.failureState).toBeUndefined()
      expect(result.message).toBe('Fiscalization is waiting for execution.')
    },
  )
})
