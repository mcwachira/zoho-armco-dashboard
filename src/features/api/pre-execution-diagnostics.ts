import { safePreExecutionBlockerMessage } from './diagnostic-safety.js'

export interface PreExecutionPlanDiagnostic {
  readonly fieldPath: string
  readonly message: string
}

export interface PreExecutionDiagnosticParseResult {
  readonly blockerCodes: readonly string[]
  readonly diagnostics: readonly PreExecutionPlanDiagnostic[]
  readonly fallbackMessage?: string
}

const prefix = 'Fiscalization was blocked before device contact. Blockers: '
const diagnosticsMarker = '. Plan diagnostics: '
const suffix = '. No device attempt was created.'
const blockerCode = /^[a-z][a-z0-9_]{0,99}$/
const fieldPath = /^invoice(?:\.[A-Za-z][A-Za-z0-9_]*(?:\[\d+\])?)+$/
const fieldEntry = /^([^:]{1,160}): (.{1,320})$/
const fieldEntrySeparator = /; (?=invoice(?:\.[A-Za-z][A-Za-z0-9_]*(?:\[\d+\])?)+: )/

const fallback = (message: string): PreExecutionDiagnosticParseResult => ({
  blockerCodes: [],
  diagnostics: [],
  fallbackMessage: message,
})

/**
 * Parses only the bounded Middleware PRE_EXECUTION_BLOCKED plan-diagnostic
 * sentence. Any unrecognized framing or entry is preserved as one fallback
 * message; the parser never guesses delimiters or repairs malformed evidence.
 */
export function parsePreExecutionDiagnostics(message: unknown): PreExecutionDiagnosticParseResult {
  if (
    typeof message !== 'string' ||
    safePreExecutionBlockerMessage('PRE_EXECUTION_BLOCKED', message) !== message
  )
    return { blockerCodes: [], diagnostics: [] }

  if (!message.startsWith(prefix) || !message.endsWith(suffix)) return fallback(message)

  const body = message.slice(prefix.length, -suffix.length)
  const markerIndex = body.indexOf(diagnosticsMarker)
  if (markerIndex <= 0 || body.indexOf(diagnosticsMarker, markerIndex + 1) !== -1)
    return fallback(message)

  const blockersText = body.slice(0, markerIndex)
  const diagnosticText = body.slice(markerIndex + diagnosticsMarker.length)
  const blockerCodes = blockersText.split(', ')
  if (
    blockerCodes.length === 0 ||
    blockerCodes.length > 12 ||
    blockerCodes.some((code) => !blockerCode.test(code)) ||
    diagnosticText.length === 0
  )
    return fallback(message)

  const entries = diagnosticText.split(fieldEntrySeparator)
  if (entries.length > 12) return fallback(message)

  const diagnostics: PreExecutionPlanDiagnostic[] = []
  for (const entry of entries) {
    const match = fieldEntry.exec(entry)
    if (!match || !fieldPath.test(match[1]!)) return fallback(message)
    diagnostics.push({ fieldPath: match[1]!, message: match[2]! })
  }

  return { blockerCodes, diagnostics }
}
