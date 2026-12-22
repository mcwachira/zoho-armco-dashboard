import { z } from 'zod'

const timestamp = z.string().datetime({ offset: true })
const identifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)
const label = z.string().trim().min(1).max(128)
const detail = z.string().trim().min(1).max(500)
const count = z.number().int().nonnegative()
const stageName = z.string().regex(/^[A-Z][A-Z0-9_]{0,39}$/)
const diagnosticCategory = z.enum([
  'customer_pin',
  'tax_configuration',
  'hs_code',
  'item_registration',
  'receipt_opening',
  'payment',
  'receipt_closing',
  'credit_note_reference',
  'financial_discrepancy',
  'device_rejection',
  'device_transport',
  'zoho_upstream',
  'fiscal_evidence',
  'reconciliation',
  'writeback',
  'unknown',
])

const diagnosticEvidence = z
  .strictObject({
    version: z.literal(1),
    documentType: z.enum(['invoice', 'credit_note']),
    requestId: identifier,
    attemptId: identifier,
    attemptNumber: z.number().int().positive().max(1_000_000),
    processingStage: stageName.optional(),
    startedAt: timestamp,
    completedAt: timestamp,
    category: diagnosticCategory,
    evidenceConfidence: z.enum(['CONFIRMED', 'SUSPECTED', 'UNKNOWN']),
    causeConfidence: z.enum(['CONFIRMED', 'SUSPECTED', 'UNKNOWN']),
    observedFailure: z.enum(['terminal_failed_attempt', 'uncertain_attempt']),
    fiscalOutcome: z.enum(['confirmed', 'uncertain', 'not_confirmed', 'unknown']),
    reconciliationState: z.enum(['required', 'not_required', 'unknown']),
    writebackState: z.enum(['pending', 'failed', 'succeeded', 'unknown']),
    deviceResultCode: z.number().int().min(0).max(999).optional(),
    commandOutcome: z.enum(['rejected', 'failed_before_transmission', 'unknown']).optional(),
    originalInvoiceNumber: z
      .string()
      .regex(/^[A-Za-z0-9 ._/#()-]{1,128}$/)
      .optional(),
    originalZohoInvoiceId: z
      .string()
      .regex(/^\d{1,32}$/)
      .optional(),
    explanation: z.string().trim().min(1).max(300),
    guidance: z.string().trim().min(1).max(300),
  })
  .superRefine((value, context) => {
    const serialized = JSON.stringify(value)
    if (new TextEncoder().encode(serialized).byteLength > 16 * 1024) {
      context.addIssue({ code: 'custom', message: 'Diagnostic evidence exceeds 16 KiB.' })
    }
  })

export const operationalIncidentDiagnosticEvidenceSchema = diagnosticEvidence

export const operationalIncidentQuery = z.strictObject({
  page: z.number().int().min(1).max(100).default(1),
  pageSize: z.number().int().min(1).max(20).default(8),
})

const incidentDocument = z.strictObject({
  type: z.enum(['invoice', 'credit_note']),
  number: label.optional(),
  zohoDocumentId: z
    .string()
    .regex(/^\d{1,32}$/)
    .optional(),
  requestId: identifier.optional(),
})

const delivery = z.strictObject({
  status: z.enum(['pending', 'sent', 'partial', 'failed', 'unavailable']),
  recipientCount: count.optional(),
  sentCount: count.optional(),
  lastAttemptAt: timestamp.optional(),
  error: detail.optional(),
})

const operationalIncident = z.strictObject({
  id: identifier,
  type: z.enum(['stuck_receipt', 'fiscalization_failed']),
  status: z.enum(['open', 'resolved']),
  detectedAt: timestamp,
  resolvedAt: timestamp.optional(),
  document: incidentDocument.optional(),
  device: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  receiptOpen: z.boolean().optional(),
  stage: stageName.optional(),
  attemptNumber: z.number().int().positive().optional(),
  errorCode: diagnosticCategory.optional(),
  errorMessage: detail.optional(),
  correlationId: identifier.optional(),
  delivery,
  diagnosticEvidence: diagnosticEvidence.nullable().optional(),
})

// The BFF validates the legacy incident fields while keeping the one optional
// additive evidence value opaque until it can be explicitly validated and
// projected. No other unknown fields are accepted at any level.
const operationalIncidentWire = z.strictObject({
  id: identifier,
  type: z.enum(['stuck_receipt', 'fiscalization_failed']),
  status: z.enum(['open', 'resolved']),
  detectedAt: timestamp,
  resolvedAt: timestamp.optional(),
  document: incidentDocument.optional(),
  device: label.optional(),
  receiptOpen: z.boolean().optional(),
  stage: label.optional(),
  attemptNumber: z.number().int().positive().optional(),
  errorCode: label.optional(),
  errorMessage: detail.optional(),
  correlationId: identifier.optional(),
  delivery,
  diagnosticEvidence: z.unknown().optional(),
})

export const operationalIncidentsPage = z
  .strictObject({
    page: z.number().int().min(1).max(100),
    pageSize: z.number().int().min(1).max(20),
    total: count,
    items: z.array(operationalIncident).max(20),
  })
  .refine(({ items }) => new Set(items.map(({ id }) => id)).size === items.length, {
    message: 'Duplicate incident identifiers',
  })

export const operationalIncidentsWirePage = z
  .strictObject({
    page: z.number().int().min(1).max(100),
    pageSize: z.number().int().min(1).max(20),
    total: count,
    items: z.array(operationalIncidentWire).max(20),
  })
  .refine(({ items }) => new Set(items.map(({ id }) => id)).size === items.length, {
    message: 'Duplicate incident identifiers',
  })

export type OperationalIncident = z.infer<typeof operationalIncident>
export type OperationalIncidentsWirePage = z.infer<typeof operationalIncidentsWirePage>
