import { z } from 'zod'
import { safeDiagnosticText } from './diagnostic-safety.js'

const category = z.enum([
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

const confidence = z.enum(['CONFIRMED', 'SUSPECTED', 'UNKNOWN'])
const text = z.string().max(500).transform(safeDiagnosticText)
const numeric = z.number().finite().min(-1_000_000).max(1_000_000)
const finiteEvidenceNumber = z.number().finite()

// Only these 23 keys are published. No raw command events or provider responses.
const evidence = z
  .strictObject({
    stage: text,
    commandName: text,
    errorCode: text,
    errorCategory: text,
    exceptionName: text,
    exceptionMessage: text,
    FPException: text,
    finalCommandOutcome: text,
    FPLibErrorCode: text,
    STE1: text,
    STE2: text,
    sku: text,
    itemName: text,
    sourceTaxTreatment: text,
    fiscalTaxTreatment: text,
    suspectedCause: text,
    parsedDeviceResultCode: numeric.int(),
    sourceVatPercentage: numeric,
    fiscalVatRate: numeric,
    customerHsCodePresent: text,
    existingOpenReceiptEvidence: text,
    customerPinEvidence: text,
    attemptNumber: numeric.int().positive(),
  })
  .partial()
  .transform((values): Readonly<Record<string, string | number>> => values)

export const failureDiagnosticSchema = z.strictObject({
  category,
  evidenceConfidence: confidence,
  causeConfidence: confidence,
  summary: text,
  observedFailure: text.optional(),
  explanation: text,
  guidance: text,
  fiscalOutcome: z.enum(['confirmed', 'uncertain', 'not_confirmed', 'unknown']),
  reconciliationState: text.optional(),
  writebackState: text.optional(),
  evidence,
})

export type FiscalizationFailureDiagnostic = Readonly<z.infer<typeof failureDiagnosticSchema>>

// Isolate unavailable or malformed optional projections without relaxing any
// required execution field. Omitted fields stay omitted on legacy responses.
export const optionalFailureDiagnosticSchema = failureDiagnosticSchema
  .nullable()
  .catch(null)
  .optional()

/** Browser DTO for diagnostics after the BFF removes untrusted prose. */
export const safeFailureDiagnosticSchema = z.strictObject({
  category,
  evidenceConfidence: confidence,
  causeConfidence: confidence,
  summary: text,
  observedFailure: text.optional(),
  explanation: text,
  guidance: text,
  fiscalOutcome: z.enum(['confirmed', 'uncertain', 'not_confirmed', 'unknown']),
  reconciliationState: z
    .enum([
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
    .optional(),
  writebackState: z
    .enum([
      'NOT_STARTED',
      'SUCCEEDED',
      'not_attempted',
      'pending',
      'in_progress',
      'succeeded',
      'failed',
      'outcome_unknown',
    ])
    .optional(),
  evidence: z
    .strictObject({
      stage: text,
      commandName: text,
      errorCode: text,
      errorCategory: text,
      exceptionName: text,
      exceptionMessage: text,
      FPException: text,
      finalCommandOutcome: text,
      FPLibErrorCode: text,
      STE1: text,
      STE2: text,
      sku: text,
      itemName: text,
      sourceTaxTreatment: text,
      fiscalTaxTreatment: text,
      suspectedCause: text,
      parsedDeviceResultCode: finiteEvidenceNumber,
      sourceVatPercentage: finiteEvidenceNumber,
      fiscalVatRate: finiteEvidenceNumber,
      customerHsCodePresent: text,
      existingOpenReceiptEvidence: text,
      customerPinEvidence: text,
      attemptNumber: finiteEvidenceNumber,
    })
    .partial(),
})

export const optionalSafeFailureDiagnosticSchema = safeFailureDiagnosticSchema.nullable().optional()

export type SafeFiscalizationFailureDiagnostic = Readonly<
  z.infer<typeof safeFailureDiagnosticSchema>
>
