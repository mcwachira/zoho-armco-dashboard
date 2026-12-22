import { describe, expect, it } from 'vitest'
import {
  safeFiscalizationErrorCategory,
  safePreExecutionBlockerMessage,
  safeRecordedFiscalizationMessage,
} from './diagnostic-safety'

describe('safe recorded fiscalization messages', () => {
  it('preserves only the stable pre-execution blocker code', () => {
    expect(safeFiscalizationErrorCategory('PRE_EXECUTION_BLOCKED')).toBe('pre_execution_blocked')
    expect(safeFiscalizationErrorCategory('PRE_EXECUTION_BLOCKED; secret')).toBeUndefined()
  })

  it('preserves the explicitly approved uncertain ZFPLabServer mutation message', () => {
    const message =
      'ZFPLabServer may have processed the fiscal mutation; response outcome is uncertain (ZFPLabServer rejection 35).'
    expect(safeRecordedFiscalizationMessage(message)).toBe(message)
  })

  it('continues to allow the existing bounded ZFPLabServer result-code message', () => {
    const message = 'ZFPLabServer command failed with result code 40.'
    expect(safeRecordedFiscalizationMessage(message)).toBe(message)
  })

  it('rejects arbitrary provider prose and secret-like additions', () => {
    expect(
      safeRecordedFiscalizationMessage(
        'ZFPLabServer may have processed the fiscal mutation; response outcome is uncertain (ZFPLabServer rejection 35). Bearer secret',
      ),
    ).toBeUndefined()
    expect(safeRecordedFiscalizationMessage('A different provider response.')).toBeUndefined()
  })

  it('allows only bounded, already-safe pre-execution diagnostics for the stable blocker code', () => {
    // Synthetic text exercises the Middleware-bounded-message safety gate;
    // it does not assert a production delimiter or blocker message format.
    const message = 'Synthetic bounded plan diagnostic text.'
    expect(safePreExecutionBlockerMessage('PRE_EXECUTION_BLOCKED', message)).toBe(message)
    expect(safePreExecutionBlockerMessage('OTHER_ERROR', message)).toBeUndefined()
    expect(
      safePreExecutionBlockerMessage('PRE_EXECUTION_BLOCKED', `${message} Bearer secret`),
    ).toBe(undefined)
    expect(
      safePreExecutionBlockerMessage('PRE_EXECUTION_BLOCKED', 'x'.repeat(8193)),
    ).toBeUndefined()
  })
})
