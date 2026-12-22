import { describe, expect, it } from 'vitest'
import { safeRecordedFiscalizationMessage } from './diagnostic-safety'

describe('safe recorded fiscalization messages', () => {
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
})
