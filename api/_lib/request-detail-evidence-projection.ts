import type { SafeFiscalizationFailureDiagnostic } from '../../src/features/api/failure-diagnostic.js'
import { failureDiagnosticSchema } from '../../src/features/api/failure-diagnostic.js'
import {
  safeFiscalizationErrorCategory,
  safePreExecutionBlockerMessage,
  safeRecordedFiscalizationMessage,
  safeDiagnosticText,
} from '../../src/features/api/diagnostic-safety.js'

const stages = new Set([
  'device',
  'CREDIT_NOTE_LINE',
  'CREDIT_NOTE_OUTCOME_UNCERTAIN',
  'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
])
const outcomes = new Set(['succeeded', 'failed', 'outcome_unknown'])
const creditStatuses = new Set([
  'SUCCEEDED',
  'FAILED',
  'OUTCOME_UNKNOWN',
  'succeeded',
  'failed',
  'outcome_unknown',
])
const etimsAttemptTypes = new Set(['poll', 'report_invoice'])
const etimsAttemptOutcomes = new Set([
  'accepted',
  'failed',
  'Failed',
  'succeeded',
  'outcome_unknown',
])
const reconciliationStates = new Set([
  'PENDING',
  'NOT_REQUIRED',
  'CONFLICT',
  'MATCH',
  'MISMATCH',
  'MISSING_CU_RECEIPT_NUMBER',
  'MISSING_KRA_URL',
  'INVALID_KRA_URL',
  'MISSING_INVOICE_NO',
  'NOT_AVAILABLE',
])
const writebackStates = new Set([
  'NOT_STARTED',
  'SUCCEEDED',
  'not_attempted',
  'pending',
  'in_progress',
  'succeeded',
  'failed',
  'outcome_unknown',
])
const deviceEvidenceScalars = [
  'commandName',
  'outcome',
  'httpStatus',
  'resultCode',
  'errorCode',
  'errorMessage',
  'errorDetails',
  'finalCommandOutcome',
  'startedAt',
  'responseObservedAt',
  'attemptNumber',
  'commandSequence',
  'productLineNumber',
  'lineNumber',
] as const
const deviceArgumentKeys = [
  'NamePLU',
  'name',
  'itemName',
  'SKU',
  'sku',
  'ProductCode',
  'productCode',
  'lineNumber',
  'LineNumber',
  'Price',
  'price',
  'MeasureUnit',
  'measureUnit',
  'unit',
  'OptionVATClass',
  'vatClass',
  'VATGrRate',
  'vatRate',
  'Quantity',
  'quantity',
  'DiscAddP',
  'Discount',
  'discount',
  'DiscountAmount',
  'discountAmount',
] as const
const deviceErrorKeys = [
  'name',
  'type',
  'code',
  'errorCode',
  'errorCategory',
  'errorMessage',
  'exceptionCategory',
  'exceptionName',
  'exceptionMessage',
  'message',
  'resultCode',
  'parsedDeviceResultCode',
  'httpStatus',
  'STE1',
  'ste1',
  'STE2',
  'ste2',
  'FPLibErrorCode',
  'fpLibErrorCode',
  'FPException',
  'transportReason',
  'finalCommandOutcome',
] as const
const deviceOutcomeKeys = [
  'open',
  'failingStage',
  'failedCommandTransmitted',
  'closeAttempted',
  'closeCommandTransmitted',
  'receiptOutcome',
] as const
const diagnosticEvidenceKeys = [
  'stage',
  'commandName',
  'errorCode',
  'errorCategory',
  'exceptionName',
  'exceptionMessage',
  'FPException',
  'finalCommandOutcome',
  'FPLibErrorCode',
  'STE1',
  'STE2',
  'sku',
  'itemName',
  'sourceTaxTreatment',
  'fiscalTaxTreatment',
  'suspectedCause',
  'parsedDeviceResultCode',
  'sourceVatPercentage',
  'fiscalVatRate',
  'customerHsCodePresent',
  'existingOpenReceiptEvidence',
  'customerPinEvidence',
  'attemptNumber',
] as const
const snapshotDecimalPattern = /^-?\d{1,16}(?:\.\d{1,6})?$/
const snapshotDatePattern = /^\d{4}-\d{2}-\d{2}$/
const snapshotCurrencyPattern = /^[A-Z]{3}$/
type RecordValue = Record<string, unknown>
const record = (value: unknown): RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as RecordValue) : {}
const records = (value: unknown): RecordValue[] => (Array.isArray(value) ? value.map(record) : [])

function safeCommandScalar(value: unknown): string | number | boolean | null | undefined {
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string' && value.length <= 500) return safeDiagnosticText(value)
  return undefined
}

function safeCommandString(value: unknown): string | null {
  const safe = safeCommandScalar(value)
  return typeof safe === 'string' ? safe : null
}

function projectAllowedScalars(value: unknown, keys: readonly string[]): RecordValue | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const source = value as RecordValue
  const projected: RecordValue = {}
  for (const key of keys) {
    if (!Object.hasOwn(source, key)) continue
    const safe = safeCommandScalar(source[key])
    if (safe !== undefined) projected[key] = safe
  }
  return projected
}

function projectDeviceOutcome(value: unknown): RecordValue | undefined {
  return projectAllowedScalars(value, deviceOutcomeKeys)
}

function projectDeviceEvidence(value: unknown): RecordValue[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 50).flatMap((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return []
    const source = entry as RecordValue
    const projected: RecordValue = {
      command: safeCommandString(source['command']),
      status: safeCommandString(source['status']),
      stage: safeCommandString(source['stage']),
      errorCategory: safeCommandString(source['errorCategory']),
    }
    for (const key of deviceEvidenceScalars) {
      if (!Object.hasOwn(source, key)) continue
      const safe = safeCommandScalar(source[key])
      if (safe !== undefined) projected[key] = safe
    }
    const args = projectAllowedScalars(source['arguments'], deviceArgumentKeys)
    if (args) projected['arguments'] = args
    const error = source['error']
    if (typeof error === 'string') {
      const safe = safeCommandScalar(error)
      if (safe !== undefined) projected['error'] = safe
    } else {
      const safeError = projectAllowedScalars(error, deviceErrorKeys)
      if (safeError && Object.keys(safeError).length) projected['error'] = safeError
    }
    return [projected]
  })
}

function safeSnapshotDecimal(value: unknown) {
  return typeof value === 'string' && value.length <= 24 && snapshotDecimalPattern.test(value)
    ? value
    : null
}

function safeSnapshotDate(value: unknown) {
  if (typeof value !== 'string' || !snapshotDatePattern.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null
}

function safeSnapshotCurrency(value: unknown) {
  return typeof value === 'string' && snapshotCurrencyPattern.test(value) ? value : null
}

function projectDiagnostic(value: unknown): SafeFiscalizationFailureDiagnostic | null | undefined {
  if (value === undefined) return undefined
  if (value === null || typeof value !== 'object') return null
  const parsed = failureDiagnosticSchema.safeParse(value)
  if (!parsed.success) return null
  const diagnostic = parsed.data
  const sourceEvidence = record(diagnostic['evidence'])
  const evidence: RecordValue = {}
  for (const key of diagnosticEvidenceKeys) {
    const field = sourceEvidence[key]
    if (typeof field === 'number' && Number.isFinite(field)) evidence[key] = field
    else if (typeof field === 'string' && field.length <= 500)
      evidence[key] = safeDiagnosticText(field)
  }
  return {
    category: diagnostic['category'],
    evidenceConfidence: diagnostic['evidenceConfidence'],
    causeConfidence: diagnostic['causeConfidence'],
    summary: safeDiagnosticText(diagnostic['summary']),
    ...(diagnostic['observedFailure'] !== undefined
      ? { observedFailure: safeDiagnosticText(diagnostic['observedFailure']) }
      : {}),
    explanation: safeDiagnosticText(diagnostic['explanation']),
    guidance: safeDiagnosticText(diagnostic['guidance']),
    fiscalOutcome: diagnostic['fiscalOutcome'],
    ...(typeof diagnostic['reconciliationState'] === 'string' &&
    reconciliationStates.has(diagnostic['reconciliationState'])
      ? { reconciliationState: diagnostic['reconciliationState'] }
      : {}),
    ...(typeof diagnostic['writebackState'] === 'string' &&
    writebackStates.has(diagnostic['writebackState'])
      ? { writebackState: diagnostic['writebackState'] }
      : {}),
    evidence,
  } as SafeFiscalizationFailureDiagnostic
}

function safeStage(value: unknown) {
  return typeof value === 'string' && stages.has(value) ? value : null
}

function projectInvoiceSnapshot(value: unknown) {
  const snapshot = record(value)
  const invoice = record(snapshot['invoice'])
  if (!Object.keys(invoice).length)
    return {
      present: snapshot['present'],
      valid: snapshot['valid'],
      version: snapshot['version'],
      snapshotId: null,
    }
  return {
    invoice: {
      // The request already carries the authoritative document identity. The
      // duplicated snapshot value has no authoritative format and is omitted.
      invoiceNumber: null,
      date: safeSnapshotDate(invoice['date']),
      currency: safeSnapshotCurrency(invoice['currency']),
      subtotal: invoice['subtotal'],
      taxTotal: invoice['taxTotal'],
      total: invoice['total'],
      lines: records(invoice['lines']).map((item) => ({
        quantity: item['quantity'],
        unitPrice: item['unitPrice'],
        lineTotal: item['lineTotal'],
      })),
    },
  }
}

function projectWriteback(value: unknown) {
  if (value === null || value === undefined) return value
  const writeback = record(value)
  return {
    ...writeback,
    errorCategory: null,
    errorDetailOmitted: writeback['errorCategory'] != null,
  }
}

function projectError(value: unknown) {
  if (value === null || value === undefined) return null
  const error = record(value)
  const code = safeFiscalizationErrorCategory(error['code']) ?? null
  const message =
    safeRecordedFiscalizationMessage(error['message']) ??
    safePreExecutionBlockerMessage(code, error['message']) ??
    null
  return code || message ? { code, message } : null
}

function projectTransmissionStatus(request: RecordValue) {
  const notStarted =
    request['attemptCount'] === 0 &&
    request['confirmedReceiptEvidence'] !== true &&
    request['transmissionStatus'] === 'TRANSMISSION_PENDING'
  return notStarted ? null : request['transmissionStatus']
}

export function projectInvoiceRequestDetail(value: unknown) {
  const request = record(record(value)['request'])
  const manualReview = record(request['manualReview'])
  const etims = record(request['etims'])
  const writeback = request['writeback']
  return {
    request: {
      ...request,
      transmissionStatus: projectTransmissionStatus(request),
      lastError: projectError(request['lastError']),
      failureDiagnostic: projectDiagnostic(request['failureDiagnostic']),
      snapshot: projectInvoiceSnapshot(request['snapshot']),
      attempts: records(request['attempts']).map((attempt) => ({
        ...attempt,
        failureDiagnostic: projectDiagnostic(attempt['failureDiagnostic']),
        stage: safeStage(attempt['stage']),
        outcome:
          typeof attempt['outcome'] === 'string' && outcomes.has(attempt['outcome'])
            ? attempt['outcome']
            : null,
        errorCode: safeFiscalizationErrorCategory(attempt['errorCode']) ?? null,
        errorMessage: safeRecordedFiscalizationMessage(attempt['errorMessage']) ?? null,
      })),
      manualReview: request['manualReview']
        ? {
            caseId: manualReview['caseId'],
            status: ['open', 'resolved'].includes(String(manualReview['status']))
              ? manualReview['status']
              : null,
            createdAt: manualReview['createdAt'],
            updatedAt: manualReview['updatedAt'],
            decisions: records(manualReview['decisions']).map((decision) => ({
              sequence: decision['sequence'],
              recordedAt: decision['recordedAt'],
            })),
          }
        : request['manualReview'],
      etims: request['etims']
        ? {
            ...etims,
            attempts: records(etims['attempts']).map((attempt) => ({
              attemptNumber: attempt['attemptNumber'],
              attemptType:
                typeof attempt['attemptType'] === 'string' &&
                etimsAttemptTypes.has(attempt['attemptType'])
                  ? attempt['attemptType']
                  : null,
              outcome:
                typeof attempt['outcome'] === 'string' &&
                etimsAttemptOutcomes.has(attempt['outcome'])
                  ? attempt['outcome']
                  : null,
              startedAt: attempt['startedAt'],
              completedAt: attempt['completedAt'],
            })),
          }
        : request['etims'],
      writeback: projectWriteback(writeback),
    },
  }
}

export function projectCreditNoteRequestDetail(value: unknown) {
  const request = record(record(value)['request'])
  const snapshot = record(request['snapshot'])
  const { deviceOutcome: rawDeviceOutcome, ...requestWithoutDeviceOutcome } = request
  const deviceOutcome = projectDeviceOutcome(rawDeviceOutcome)
  return {
    request: {
      ...requestWithoutDeviceOutcome,
      transmissionStatus: projectTransmissionStatus(request),
      lastError: projectError(request['lastError']),
      failureDiagnostic: projectDiagnostic(request['failureDiagnostic']),
      ...(deviceOutcome && Object.keys(deviceOutcome).length ? { deviceOutcome } : {}),
      snapshot: {
        // The request's top-level documentNumber remains authoritative.
        documentNumber: null,
        date: safeSnapshotDate(snapshot['date']),
        currency: safeSnapshotCurrency(snapshot['currency']),
        subtotal: safeSnapshotDecimal(snapshot['subtotal']),
        taxTotal: safeSnapshotDecimal(snapshot['taxTotal']),
        amount: safeSnapshotDecimal(snapshot['amount']),
        lines: records(snapshot['lines']).map((line) => ({
          quantity: safeSnapshotDecimal(line['quantity']),
          rate: safeSnapshotDecimal(line['rate']),
          lineAmount: safeSnapshotDecimal(line['lineAmount']),
          taxPercentage: safeSnapshotDecimal(line['taxPercentage']),
        })),
      },
      attempts: records(request['attempts']).map((attempt) => ({
        attemptNumber: attempt['attemptNumber'],
        stage: safeStage(attempt['stage']),
        status:
          typeof attempt['status'] === 'string' && creditStatuses.has(attempt['status'])
            ? attempt['status']
            : null,
        startedAt: attempt['startedAt'],
        completedAt: attempt['completedAt'],
        errorCategory: safeFiscalizationErrorCategory(attempt['errorCategory']) ?? null,
        errorDetails: safeRecordedFiscalizationMessage(attempt['errorDetails']) ?? null,
        failureDiagnostic: projectDiagnostic(attempt['failureDiagnostic']),
        deviceEvidence: projectDeviceEvidence(attempt['deviceEvidence']),
      })),
      writeback: projectWriteback(request['writeback']),
      diagnostics: records(request['diagnostics']).map((diagnostic) => ({
        collectedAt: diagnostic['collectedAt'],
        hasPersistedEvidence: diagnostic['hasPersistedEvidence'],
      })),
    },
  }
}

export function projectInvoiceListPage(value: unknown) {
  const page = record(value)
  return {
    ...page,
    items: records(page['items']).map((item) => ({
      ...item,
      transmissionStatus: projectTransmissionStatus(item),
      lastError: item['lastError'] ? { code: null, message: null } : null,
    })),
  }
}

export function projectCreditNoteListPage(value: unknown) {
  const page = record(value)
  return {
    ...page,
    items: records(page['items']).map((item) => ({
      ...item,
      transmissionStatus: projectTransmissionStatus(item),
      lastError: item['lastError'] ? { code: null, message: null } : null,
    })),
  }
}
