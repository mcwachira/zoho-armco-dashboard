import { it, expect } from 'vitest'
import { safeDiagnosticText } from './diagnostic-safety'
import { safeLogMetadata } from './log-metadata'

it('retains the exact log dictionary and omits unknown or malformed values', () => {
  const text =
    'diagnosticEvent executionStage commandName sourceLineId vatClass finalCommandOutcome outcome exceptionCategory exceptionName exceptionMessage underlyingExceptionName underlyingExceptionMessage FPLibErrorCode fpLibErrorCode FPException STE1 STE2 ste1 ste2 transportReason transportOutcome reason'.split(
      ' ',
    )
  const nested =
    'name type exceptionCategory exceptionMessage message kind reason ste1 ste2 fpLibErrorCode resultCode httpStatus statusCode'.split(
      ' ',
    )
  const valid = {
    ...Object.fromEntries(text.map((key) => [key, 'x'.repeat(512)])),
    emittedLevel: 'debug',
    operationalSeverity: 'warning',
    articleOrdinal: 0,
    parsedDeviceResultCode: 40,
    resultCode: 1,
    httpStatusCode: 400,
    attemptNumber: 1,
    commandDurationMs: 1.2,
    serializationSucceeded: false,
    transportInvoked: true,
    parsed: false,
    deviceError: Object.fromEntries(nested.map((key) => [key, 'test'])),
  }
  expect(safeLogMetadata(valid)).toEqual(valid)
  expect(safeLogMetadata({ ...valid, articleOrdinal: '01' }).articleOrdinal).toBe('01')
  expect(
    safeLogMetadata({
      unknown: true,
      rawResponse: { token: 'secret' },
      customerPin: 'P111111111X',
      deviceError: { name: 'test', reason: { unsafe: 1 }, raw: 1 },
      operationalSeverity: 'info',
      emittedLevel: 'notice',
      STE1: 'x'.repeat(513),
      parsed: 'true',
      commandName: 1,
      resultCode: Infinity,
      articleOrdinal: false,
    }),
  ).toEqual({ deviceError: { name: 'test' } })
})

it.each([
  'A123456789Z',
  'Bearer abc',
  'Authorization: test',
  'https://device.local:88',
  'P123456789X',
  'COM3',
  '192.168.1.4:55',
  'refresh_token=sensitive',
  'clientSecret=abc',
  'Zoho-oauthtoken abc',
  '{"raw":"payload"}',
  'customer@example.test',
  'Bearer%20abc',
])('redacts sensitive free text %s', (value) => {
  expect(safeDiagnosticText(value)).toBe('[redacted]')
})
