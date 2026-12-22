import type {
  DocumentDetail,
  DocumentDetailUpstream,
  DocumentPage,
  DocumentPageUpstream,
} from '../../src/features/api/document-contracts.js'
import {
  safeFiscalizationErrorCategory,
  safeRecordedFiscalizationMessage,
} from '../../src/features/api/diagnostic-safety.js'

/** These command identities are present in the checked-in G03 workflows. */
const commandNames = new Set([
  'OpenInvoiceWithCustomerData',
  'OpenCreditNoteWithFreeCustomerData',
  'SellPLUfromExtDB',
  'CloseReceipt',
  'CancelReceipt',
])

const fiscalStatuses = new Set([
  'Pending',
  'InProgress',
  'Succeeded',
  'Failed',
  'OutcomeUnknown',
  'PENDING',
  'VALIDATING',
  'READY',
  'IN_PROGRESS',
  'DEVICE_OPEN_CONFIRMED',
  'ITEMS_REGISTERED',
  'CLOSE_PENDING',
  'FISCALIZED',
  'RECONCILIATION_REQUIRED',
  'RECONCILING',
  'WRITEBACK_PENDING',
  'COMPLETED',
  'FAILED',
  'MANUAL_REVIEW_REQUIRED',
  'BLOCKED_CAPABILITY',
])
const writebackStatuses = new Set([
  'not_attempted',
  'pending',
  'in_progress',
  'succeeded',
  'failed',
  'outcome_unknown',
])
const upstreamWritebackStatusMap: Readonly<Record<string, string>> = {
  NOT_STARTED: 'not_attempted',
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  OUTCOME_UNKNOWN: 'outcome_unknown',
}
const transmissionStatuses = new Set(['TRANSMISSION_PENDING', 'TRANSMISSION_CONFIRMED'])
const reconciliationStatuses = new Set([
  'MATCH',
  'MISMATCH',
  'MISSING_CU_RECEIPT_NUMBER',
  'MISSING_KRA_URL',
  'INVALID_KRA_URL',
  'MISSING_INVOICE_NO',
  'NOT_AVAILABLE',
])
const documentReconciliationStatuses = new Set(['CONFIRMED', 'PENDING'])
const attemptOutcomes = new Set(['succeeded', 'failed', 'outcome_unknown'])
const attemptStatuses = new Set([...fiscalStatuses, 'succeeded', 'failed', 'outcome_unknown'])
const creditNoteStages = new Set([
  'CREDIT_NOTE_OUTCOME_UNCERTAIN',
  'CREDIT_NOTE_REJECTED_BEFORE_OPEN',
  'CREDIT_NOTE_LINE',
  'device',
])
const timestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
// The checked-in Phase 2B receipt fixtures and existing reconciliation tests
// use 19 digit CU receipt identifiers. Never emit a nonconforming string.
const receiptNumberPattern = /^\d{19}$/
const receiptIdentifierPattern = /^\d{1,64}$/
// Fiscalization snapshot numeric values are displayed as business evidence.
// Do not let arbitrary upstream strings hitch a ride through these fields.
const snapshotDecimalPattern = /^-?\d{1,16}(?:\.\d{1,6})?$/

function safeSnapshotDecimal(value: string | number | null | undefined) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string' || value.length > 24 || !snapshotDecimalPattern.test(value))
    return undefined
  return Number.isFinite(Number(value)) ? value : undefined
}

function enumValue(value: string | null | undefined, allowed: Set<string>) {
  return value != null && allowed.has(value) ? value : undefined
}

function safeTimestamp(value: string | null | undefined) {
  if (!value || !timestampPattern.test(value)) return undefined
  const time = Date.parse(value)
  return Number.isFinite(time) ? value : undefined
}

function safeReceipt(value: string | null | undefined) {
  return value && receiptNumberPattern.test(value) ? value : undefined
}

function safeDiagnostic(value: string | null | undefined) {
  return safeFiscalizationErrorCategory(value)
}

function safeTechnicalMessage(value: string | null | undefined) {
  return safeRecordedFiscalizationMessage(value)
}

function safeDocumentReference(value: string | null | undefined) {
  return typeof value === 'string' &&
    value.length <= 128 &&
    /^[A-Za-z0-9][A-Za-z0-9 _./-]*$/.test(value)
    ? value
    : undefined
}

/**
 * Receipt verification URLs may use any HTTP(S) host, matching the existing
 * Dashboard URL safety contract. Credentials, fragments and unknown query
 * parameters are still rejected so URL-shaped secrets cannot pass through.
 */
function safeKraUrl(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash)
      return undefined
    const keys = [...url.searchParams.keys()]
    if (keys.some((key) => !['invoiceNo', 'actionCode'].includes(key))) return undefined
    if (url.searchParams.getAll('invoiceNo').length !== 1) return undefined
    if (!receiptIdentifierPattern.test(url.searchParams.get('invoiceNo') ?? '')) return undefined
    if (
      url.searchParams.has('actionCode') &&
      (url.searchParams.getAll('actionCode').length !== 1 ||
        url.pathname !== '/KRA-Portal/invoiceChk.htm' ||
        url.searchParams.get('actionCode') !== 'loadPage')
    )
      return undefined
    return url.href
  } catch {
    return undefined
  }
}

type CommandSequence = NonNullable<
  NonNullable<DocumentDetailUpstream['fiscalizationRequest']>['commandSequence']
>
type SafeFiscalization = NonNullable<DocumentDetail['fiscalizationRequest']>
type SafeCommandSequence = SafeFiscalization['commandSequence']
type SafeReconciliation = NonNullable<DocumentDetail['reconciliation']>

function projectCommands(value: CommandSequence | null | undefined): SafeCommandSequence {
  if (!Array.isArray(value)) return undefined
  const commands = value.flatMap((entry) =>
    entry && typeof entry.command === 'string' && commandNames.has(entry.command)
      ? [{ command: entry.command }]
      : [],
  )
  return (commands.length ? commands : undefined) as SafeCommandSequence
}

function projectReceiptValues(
  value:
    | {
        cuReceiptNumber?: string | null
        kraQrUrl?: string | null
        fiscalizedAt?: string | null
      }
    | null
    | undefined,
) {
  if (!value) return value
  const cuReceiptNumber = safeReceipt(value.cuReceiptNumber)
  const kraQrUrl = safeKraUrl(value.kraQrUrl)
  const fiscalizedAt = safeTimestamp(value.fiscalizedAt)
  if (!cuReceiptNumber && !kraQrUrl && !fiscalizedAt) return undefined
  return {
    ...(cuReceiptNumber ? { cuReceiptNumber } : {}),
    ...(kraQrUrl ? { kraQrUrl } : {}),
    ...(fiscalizedAt ? { fiscalizedAt } : {}),
  }
}

function projectReconciliation(
  value: DocumentDetailUpstream['reconciliation'],
): SafeReconciliation | undefined {
  if (!value) return undefined
  const status = enumValue(value.status, reconciliationStatuses) as
    SafeReconciliation['status'] | undefined
  if (!status) return undefined
  const cuReceiptNumber = value.cuReceiptNumber === null ? null : safeReceipt(value.cuReceiptNumber)
  const kraUrl = value.kraUrl === null ? null : safeKraUrl(value.kraUrl)
  const invoiceNo = value.invoiceNo === null ? null : safeReceipt(value.invoiceNo)
  // Preserve original evidence only when it is in the verified receipt/URL
  // formats. The unbounded upstream reason is never forwarded or rewritten as
  // a claim about fiscal outcome.
  return {
    status,
    cuReceiptNumber: cuReceiptNumber ?? null,
    invoiceNo: invoiceNo ?? null,
    kraUrl: kraUrl ?? null,
    reason: 'Source reconciliation explanation omitted from this response.' as const,
  }
}

function projectFiscalizationRequest(
  value: DocumentDetailUpstream['fiscalizationRequest'],
): SafeFiscalization | null | undefined {
  if (!value) return value

  const status = enumValue(value.status, fiscalStatuses)
  const executionStatus = enumValue(value.executionStatus, fiscalStatuses)
  const deviceOutcome = enumValue(value.deviceOutcome, fiscalStatuses)
  const kraTransmissionStatus = enumValue(
    value.kraTransmissionStatus ?? value.transmissionStatus,
    transmissionStatuses,
  )
  const writebackStatus = enumValue(
    upstreamWritebackStatusMap[value.writebackStatus ?? ''] ?? value.writebackStatus,
    writebackStatuses,
  )
  const reconciliationStatus = enumValue(value.reconciliationStatus, documentReconciliationStatuses)
  const attemptCount =
    typeof value.attemptCount === 'number' &&
    Number.isSafeInteger(value.attemptCount) &&
    value.attemptCount >= 0
      ? value.attemptCount
      : undefined
  const requestId =
    value.requestId && requestIdPattern.test(value.requestId) ? value.requestId : undefined
  const cuReceiptNumber = safeReceipt(value.cuReceiptNumber ?? value.receiptNumber)
  const kraQrUrl = safeKraUrl(value.kraQrUrl ?? value.qrCode)
  const fiscalizedAt = safeTimestamp(value.fiscalizedAt)
  const submittedAt = safeTimestamp(value.submittedAt)
  const startedAt = safeTimestamp(value.startedAt)
  const completedAt = safeTimestamp(value.completedAt)
  const commandSequence = projectCommands(value.commandSequence)
  const attempts = value.attempts?.map((attempt) => {
    const attemptStatus = enumValue(
      'status' in attempt ? attempt.status : undefined,
      attemptStatuses,
    )
    const outcome =
      typeof attempt === 'object' && attempt !== null && 'outcome' in attempt
        ? enumValue(attempt.outcome, attemptOutcomes)
        : undefined
    const stage =
      typeof attempt === 'object' && attempt !== null && 'stage' in attempt
        ? typeof attempt.stage === 'string' && creditNoteStages.has(attempt.stage)
          ? attempt.stage
          : undefined
        : undefined
    const errorCode =
      typeof attempt === 'object' && attempt !== null && 'errorCode' in attempt
        ? safeDiagnostic(attempt.errorCode)
        : undefined
    const errorMessage =
      typeof attempt === 'object' && attempt !== null && 'errorMessage' in attempt
        ? safeTechnicalMessage(attempt.errorMessage)
        : undefined
    const errorCategory =
      typeof attempt === 'object' && attempt !== null && 'errorCategory' in attempt
        ? safeDiagnostic(attempt.errorCategory)
        : undefined
    const errorDetails =
      typeof attempt === 'object' && attempt !== null && 'errorDetails' in attempt
        ? safeTechnicalMessage(attempt.errorDetails)
        : undefined
    const attemptNumber =
      typeof attempt.attemptNumber === 'number' &&
      Number.isSafeInteger(attempt.attemptNumber) &&
      attempt.attemptNumber > 0 &&
      attempt.attemptNumber <= 1000
        ? attempt.attemptNumber
        : typeof attempt.attemptNumber === 'string' &&
            /^\d{1,4}$/.test(attempt.attemptNumber) &&
            Number(attempt.attemptNumber) > 0 &&
            Number(attempt.attemptNumber) <= 1000
          ? attempt.attemptNumber
          : undefined
    const attemptStartedAt = safeTimestamp(attempt.startedAt)
    const attemptCompletedAt = safeTimestamp(attempt.completedAt)
    const commandSequence = projectCommands(
      'commandSequence' in attempt ? attempt.commandSequence : undefined,
    )
    return {
      ...(attemptNumber !== undefined ? { attemptNumber } : {}),
      ...(attemptStatus ? { status: attemptStatus } : {}),
      ...(outcome ? { outcome } : {}),
      ...(stage ? { stage } : {}),
      ...(errorCode ? { errorCode } : {}),
      ...(errorMessage ? { errorMessage } : {}),
      ...(errorCategory ? { errorCategory } : {}),
      ...(errorDetails ? { errorDetails } : {}),
      ...(attemptStartedAt ? { startedAt: attemptStartedAt } : {}),
      ...(attemptCompletedAt ? { completedAt: attemptCompletedAt } : {}),
      ...(commandSequence ? { commandSequence } : {}),
    }
  })

  const deviceValues = projectReceiptValues(value.deviceValues)
  const writebackValues = projectReceiptValues(value.writebackValues)
  const reconciliation = projectReconciliation(value.reconciliation)
  const errorCategory = safeDiagnostic(value.errorCategory)
  const errorDetails = safeTechnicalMessage(value.errorDetails)
  const outcomeUnknownReason = safeTechnicalMessage(value.outcomeUnknownReason)
  const capabilityBlockers = value.capabilityBlockers?.flatMap((blocker) => {
    const safe = safeDiagnostic(blocker)
    return safe ? [safe] : []
  })
  const originalInvoice = value.originalInvoice
    ? {
        ...(value.originalInvoice.zohoInvoiceId &&
        requestIdPattern.test(value.originalInvoice.zohoInvoiceId)
          ? { zohoInvoiceId: value.originalInvoice.zohoInvoiceId }
          : {}),
        ...(value.originalInvoice.invoiceNumber
          ? { invoiceNumber: safeDocumentReference(value.originalInvoice.invoiceNumber) }
          : {}),
        ...(value.originalInvoice.cuReceiptNumber
          ? { cuReceiptNumber: safeReceipt(value.originalInvoice.cuReceiptNumber) }
          : {}),
      }
    : undefined
  const snapshot = value.snapshot
    ? {
        ...(value.snapshot.capturedAt && timestampPattern.test(value.snapshot.capturedAt)
          ? { capturedAt: value.snapshot.capturedAt }
          : {}),
        ...(value.snapshot.lineItems
          ? {
              lineItems: value.snapshot.lineItems.map((item) => {
                const quantity = safeSnapshotDecimal(item.quantity)
                const unitPrice = safeSnapshotDecimal(item.unitPrice)
                return {
                  ...(quantity !== undefined ? { quantity } : {}),
                  ...(unitPrice !== undefined ? { unitPrice } : {}),
                }
              }),
            }
          : {}),
      }
    : undefined

  // No arbitrary text is copied from the execution, command, device, or
  // writeback evidence properties. Statuses and evidence are retained only
  // when they match existing Dashboard contract enums/receipt formats.
  return {
    ...(requestId ? { requestId } : {}),
    ...(status ? { status } : {}),
    ...(executionStatus ? { executionStatus } : {}),
    ...(deviceOutcome ? { deviceOutcome } : {}),
    ...(kraTransmissionStatus ? { kraTransmissionStatus } : {}),
    ...(writebackStatus ? { writebackStatus } : {}),
    ...(reconciliationStatus ? { reconciliationStatus } : {}),
    ...(attemptCount !== undefined ? { attemptCount } : {}),
    ...(errorCategory ? { errorCategory } : {}),
    ...(errorDetails ? { errorDetails } : {}),
    ...(outcomeUnknownReason ? { outcomeUnknownReason } : {}),
    ...(capabilityBlockers?.length ? { capabilityBlockers } : {}),
    ...(originalInvoice ? { originalInvoice } : {}),
    ...(submittedAt ? { submittedAt } : {}),
    ...(startedAt ? { startedAt } : {}),
    ...(completedAt ? { completedAt } : {}),
    ...(typeof value.receiptConfirmed === 'boolean'
      ? { receiptConfirmed: value.receiptConfirmed }
      : {}),
    ...(typeof value.requiresManualReview === 'boolean'
      ? { requiresManualReview: value.requiresManualReview }
      : {}),
    ...(cuReceiptNumber ? { cuReceiptNumber } : {}),
    ...(kraQrUrl ? { kraQrUrl } : {}),
    ...(fiscalizedAt ? { fiscalizedAt } : {}),
    ...(reconciliation ? { reconciliation } : {}),
    ...(snapshot ? { snapshot } : {}),
    ...(commandSequence ? { commandSequence } : {}),
    ...(deviceValues ? { deviceValues } : {}),
    ...(writebackValues ? { writebackValues } : {}),
    ...(attempts ? { attempts } : {}),
  } as unknown as SafeFiscalization
}

/**
 * Return a new BFF response. The validated Zoho source document is preserved;
 * the separate G03 evidence path is projected through its explicit allowlist.
 */
export function projectDocumentDetailEvidence(detail: DocumentDetailUpstream): DocumentDetail {
  const reconciliation = detail.reconciliation
  return {
    ...detail,
    document: { ...detail.document },
    fiscalizationRequest: projectFiscalizationRequest(detail.fiscalizationRequest) ?? null,
    reconciliation: reconciliation
      ? (projectReconciliation(reconciliation) ?? null)
      : reconciliation,
  }
}

/** Apply the same evidence projection to every row in a validated list page. */
export function projectDocumentPageEvidence(page: DocumentPageUpstream): DocumentPage {
  return {
    ...page,
    items: page.items.map((item) => {
      const reconciliation = item.reconciliation
      const fiscalizationRequest = item.fiscalizationRequest
      return {
        ...item,
        reconciliation: reconciliation
          ? (projectReconciliation(reconciliation) ?? null)
          : reconciliation,
        fiscalizationRequest: fiscalizationRequest
          ? (projectFiscalizationRequest(fiscalizationRequest) ?? null)
          : fiscalizationRequest,
      }
    }),
  }
}
