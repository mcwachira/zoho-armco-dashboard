import type { SafeFiscalizationFailureDiagnostic } from '../../src/features/api/failure-diagnostic.js'
import { failureDiagnosticSchema } from '../../src/features/api/failure-diagnostic.js'

const commands = new Set([
  'OpenInvoiceWithCustomerData',
  'OpenCreditNoteWithFreeCustomerData',
  'SellPLUfromExtDB',
  'CloseReceipt',
  'CancelReceipt',
])
const stages = new Set(['device', 'CREDIT_NOTE_LINE'])
const outcomes = new Set(['succeeded', 'failed', 'outcome_unknown'])
const creditStatuses = new Set([
  'SUCCEEDED',
  'FAILED',
  'OUTCOME_UNKNOWN',
  'succeeded',
  'failed',
  'outcome_unknown',
])
const commandOutcomes = new Set(['rejected', 'unknown', 'failed_before_transmission'])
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
  'MATCH',
  'MISMATCH',
  'MISSING_CU_RECEIPT_NUMBER',
  'MISSING_KRA_URL',
  'INVALID_KRA_URL',
  'MISSING_INVOICE_NO',
  'NOT_AVAILABLE',
])
const writebackStates = new Set([
  'not_attempted',
  'pending',
  'in_progress',
  'succeeded',
  'failed',
  'outcome_unknown',
])
const snapshotDecimalPattern = /^-?\d{1,16}(?:\.\d{1,6})?$/
const snapshotDatePattern = /^\d{4}-\d{2}-\d{2}$/
const snapshotCurrencyPattern = /^[A-Z]{3}$/
type RecordValue = Record<string, unknown>
const record = (value: unknown): RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as RecordValue) : {}
const records = (value: unknown): RecordValue[] => (Array.isArray(value) ? value.map(record) : [])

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
  for (const key of [
    'parsedDeviceResultCode',
    'sourceVatPercentage',
    'fiscalVatRate',
    'attemptNumber',
  ]) {
    const field = sourceEvidence[key]
    if (typeof field !== 'number' || !Number.isFinite(field)) continue
    if (key === 'parsedDeviceResultCode' && Number.isInteger(field) && field >= 0 && field <= 9999)
      evidence[key] = field
    if ((key === 'sourceVatPercentage' || key === 'fiscalVatRate') && field >= 0 && field <= 100)
      evidence[key] = field
    if (key === 'attemptNumber' && Number.isInteger(field) && field >= 1 && field <= 1000)
      evidence[key] = field
  }
  if (
    typeof sourceEvidence['commandName'] === 'string' &&
    commands.has(sourceEvidence['commandName'])
  )
    evidence['commandName'] = sourceEvidence['commandName']
  if (
    typeof sourceEvidence['finalCommandOutcome'] === 'string' &&
    commandOutcomes.has(sourceEvidence['finalCommandOutcome'])
  )
    evidence['finalCommandOutcome'] = sourceEvidence['finalCommandOutcome']
  return {
    category: diagnostic['category'],
    evidenceConfidence: diagnostic['evidenceConfidence'],
    causeConfidence: diagnostic['causeConfidence'],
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

export function projectInvoiceRequestDetail(value: unknown) {
  const request = record(record(value)['request'])
  const manualReview = record(request['manualReview'])
  const etims = record(request['etims'])
  const writeback = request['writeback']
  return {
    request: {
      ...request,
      lastError: request['lastError'] ? { code: null, message: null } : null,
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
        errorCode: null,
        errorMessage: null,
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
  return {
    request: {
      ...request,
      lastError: request['lastError'] ? { code: null, message: null } : null,
      failureDiagnostic: projectDiagnostic(request['failureDiagnostic']),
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
        errorCategory: null,
        errorDetails: null,
        failureDiagnostic: projectDiagnostic(attempt['failureDiagnostic']),
        deviceEvidence: records(attempt['deviceEvidence']).map((evidence) => ({
          command:
            typeof evidence['command'] === 'string' && commands.has(evidence['command'])
              ? evidence['command']
              : null,
          status: ['response_received', 'command_error'].includes(String(evidence['status']))
            ? evidence['status']
            : null,
          stage: safeStage(evidence['stage']),
          errorCategory: null,
        })),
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
      lastError: item['lastError'] ? { code: null, message: null } : null,
    })),
  }
}
