import type { z } from 'zod'
import { safeDiagnosticText } from './diagnostic-safety.js'

type Json = z.output<ReturnType<typeof z.json>>
type Fields = Record<string, Json>

const textKeys = new Set([
  'operation', // legacy Dashboard logs
  'diagnosticEvent',
  'executionStage',
  'commandName',
  'sourceLineId',
  'vatClass',
  'finalCommandOutcome',
  'outcome',
  'exceptionCategory',
  'exceptionName',
  'exceptionMessage',
  'underlyingExceptionName',
  'underlyingExceptionMessage',
  'FPLibErrorCode',
  'fpLibErrorCode',
  'FPException',
  'STE1',
  'STE2',
  'ste1',
  'ste2',
  'transportReason',
  'transportOutcome',
  'reason',
])
const numberKeys = new Set([
  'parsedDeviceResultCode',
  'resultCode',
  'httpStatusCode',
  'attemptNumber',
  'commandDurationMs',
])
const flagKeys = new Set(['serializationSucceeded', 'transportInvoked', 'parsed'])
const deviceKeys = new Set([
  'name',
  'type',
  'exceptionCategory',
  'exceptionMessage',
  'message',
  'kind',
  'reason',
  'ste1',
  'ste2',
  'fpLibErrorCode',
  'resultCode',
  'httpStatus',
  'statusCode',
])
const detailKeys = new Set([...deviceKeys, 'code', 'detail', 'status', 'stage', 'commandName'])

function boundedText(value: Json): value is string {
  return typeof value === 'string' && value.length <= 512
}

function safeFields(value: Json, allowed: Set<string>) {
  const fields: Fields = {}
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (!allowed.has(key)) continue
      if (boundedText(item)) fields[key] = safeDiagnosticText(item)
      else if (typeof item === 'number' && Number.isFinite(item)) fields[key] = item
    }
  }
  return Object.keys(fields).length ? fields : undefined
}

export function safeErrorDetails(value: Json) {
  return boundedText(value) ? safeDiagnosticText(value) : safeFields(value, detailKeys)
}

export function validOperationalSeverity(value: unknown) {
  return value === 'error' || value === 'warning' ? value : undefined
}

// Project once at the shared parsing boundary for display, clipboard and JSON export.
// Never recurse through provider objects, even inside an approved metadata key.
export function safeLogMetadata(metadata: Fields) {
  const result: Fields = {}
  for (const [key, value] of Object.entries(metadata)) {
    if (key === 'operationalSeverity') {
      const severity = validOperationalSeverity(value)
      if (severity) result[key] = severity
    } else if (
      key === 'emittedLevel' &&
      typeof value === 'string' &&
      ['info', 'debug', 'error', 'warning'].includes(value)
    ) {
      result[key] = value
    } else if (key === 'deviceError') {
      const device = safeFields(value, deviceKeys)
      if (device) result[key] = device
    } else if ((textKeys.has(key) || key === 'articleOrdinal') && boundedText(value)) {
      result[key] = safeDiagnosticText(value)
    } else if (
      (numberKeys.has(key) || key === 'articleOrdinal') &&
      typeof value === 'number' &&
      Number.isFinite(value)
    ) {
      result[key] = value
    } else if (flagKeys.has(key) && typeof value === 'boolean') {
      result[key] = value
    }
  }
  return result
}
