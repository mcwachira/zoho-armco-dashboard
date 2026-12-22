import { z } from 'zod'
import { receiptReconciliationSchema } from './reconciliation-contracts.js'

/**
 * Narrow source bindings include user-provided Zoho response samples.
 * Their presence in actual middleware responses remains unverified. Unknown
 * fields are stripped at the BFF; missing/unsupported values stay unavailable.
 * No history DTO, monetary calculation or receipt inference is used here.
 * See docs/DOCUMENT-API-INTEGRATION.md for the confirmation checklist.
 */
const text = z.string().max(10_000).nullish().catch(undefined)
// Provider IDs may be safe JSON integers. Fiscal receipt identifiers stay strings.
const sourceId = z
  .union([
    z.string().max(10_000),
    z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).transform(String),
  ])
  .nullish()
  .catch(undefined)
const value = z
  .union([z.string().max(10_000), z.number().finite()])
  .nullish()
  .catch(undefined)
const safeSnapshotDecimal = z
  .union([
    z
      .string()
      .max(24)
      .regex(/^-?\d{1,16}(?:\.\d{1,6})?$/),
    z.number().finite(),
  ])
  .nullish()
// Retain bounded source text so reconciliation distinguishes invalid from absent.
// Rendering validates hyperlinks separately with safeVerificationUrl.
const verificationUrlText = z.string().max(2048).nullish().catch(undefined)

const tax = z.object({ tax_id: sourceId, tax_name: text, tax_percentage: value, tax_amount: value })
const line = z.object({
  item_id: sourceId,
  sku: text,
  unit: text,
  hs_code: text,
  hs_name: text,
  line_subtotal: value,
  name: text,
  description: text,
  quantity: value,
  rate: value,
  discount: value,
  discount_amount: value,
  tax_id: sourceId,
  tax_name: text,
  tax_percentage: value,
  tax_amount: value,
  item_total: value,
})
const address = z.object({
  attention: text,
  address: text,
  street2: text,
  city: text,
  state: text,
  zip: sourceId,
  country: text,
})
export const provisionalZohoDocumentSchema = z.object({
  invoice_id: sourceId,
  invoice_number: text,
  creditnote_id: sourceId,
  creditnote_number: text,
  customer_id: sourceId,
  customer_name: text,
  created_time: text,
  last_modified_time: text,
  updated_time: text,
  date: text,
  due_date: text,
  currency_code: text,
  status: text,
  payment_terms: value,
  payment_terms_label: text,
  total: value,
  balance: value,
  payment_made: value,
  credits_applied: value,
  sub_total: value,
  discount_total: value,
  discount: value,
  discount_type: text,
  is_discount_before_tax: z.boolean().nullish().catch(undefined),
  is_inclusive_tax: z.boolean().nullish().catch(undefined),
  tax_total: value,
  adjustment: value,
  reference_number: text,
  notes: text,
  terms: text,
  billing_address: address.nullish().catch(undefined),
  line_items: z.array(line).max(2000).nullish().catch(undefined),
  taxes: z.array(tax).max(100).nullish().catch(undefined),
  invoices: z
    .array(z.object({ invoice_id: sourceId, invoice_number: text, amount: value }))
    .max(2000)
    .nullish()
    .catch(undefined),
})

// These are provisional field names, including the nested attempt projection.
// Presence is never treated as confirmed fiscalization or receipt provenance.
const upstreamCommand = z
  .object({
    command: z.string().max(128).nullish().catch(undefined),
    arguments: z
      .record(z.string().max(128), value)
      .refine((record) => Object.keys(record).length <= 100)
      .optional(),
    response: text,
    errorCode: text,
    errorMessage: text,
  })
  .strict()

const upstreamAttempt = z
  .object({
    attemptNumber: value,
    status: text,
    startedAt: text,
    completedAt: text,
    deviceResult: text,
    errorCode: text,
    errorMessage: text,
    commandSequence: z.array(upstreamCommand).max(1000).nullish(),
  })
  .strict()

/** Bounded wire shape accepted only inside the server-side BFF boundary. */
export const provisionalFiscalizationUpstreamSchema = z
  .object({
    requestId: text,
    status: text,
    executionStatus: text,
    deviceOutcome: text,
    kraTransmissionStatus: text,
    writebackStatus: text,
    submittedAt: text,
    startedAt: text,
    completedAt: text,
    receiptConfirmed: z.boolean().nullish(),
    requiresManualReview: z.boolean().nullish(),
    cuSerialNumber: text,
    reconciliation: receiptReconciliationSchema.nullish(),
    snapshot: z
      .object({
        capturedAt: text,
        lineItems: z
          .array(
            z
              .object({
                name: text,
                description: text,
                itemId: text,
                quantity: value,
                unitPrice: value,
                taxClass: text,
                hsCode: text,
                hsName: text,
                exemptionNum: text,
              })
              .strict(),
          )
          .max(2000)
          .nullish(),
      })
      .strict()
      .nullish(),
    commandSequence: z.array(upstreamCommand).max(1000).nullish(),
    deviceValues: z
      .object({
        cuSerialNumber: text,
        cuReceiptNumber: text,
        kraQrUrl: text,
        fiscalizedAt: text,
        kraTransmissionResult: text,
      })
      .strict()
      .nullish(),
    writebackValues: z
      .object({
        cuSerialNumber: text,
        cuReceiptNumber: text,
        kraQrUrl: text,
        fiscalizedAt: text,
        result: text,
      })
      .strict()
      .nullish(),
    cuReceiptNumber: text,
    kraQrUrl: verificationUrlText,
    fiscalizedAt: text,
    deviceResult: text,
    errorCode: text,
    errorMessage: text,
    attempts: z.array(upstreamAttempt).max(1000).nullish().catch(undefined),
  })
  .strict()

const safeTimestamp = z
  .string()
  .max(40)
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)))
const safeRequestId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)
const safeReceiptNumber = z.string().regex(/^\d{1,64}$/)
const safeCommandName = z.enum([
  'OpenInvoiceWithCustomerData',
  'OpenCreditNoteWithFreeCustomerData',
  'SellPLUfromExtDB',
  'CloseReceipt',
  'CancelReceipt',
])
const fiscalStatuses = [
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
] as const
const safeFiscalStatus = z.enum(fiscalStatuses)
const safeTransmissionStatus = z.enum(['TRANSMISSION_PENDING', 'TRANSMISSION_CONFIRMED'])
const safeWritebackStatus = z.enum([
  'not_attempted',
  'pending',
  'in_progress',
  'succeeded',
  'failed',
  'outcome_unknown',
])
const safeKraUrl = z
  .string()
  .max(2048)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value)
      const keys = [...url.searchParams.keys()]
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.hash &&
        keys.every((key) => ['invoiceNo', 'actionCode'].includes(key)) &&
        keys.filter((key) => key === 'invoiceNo').length === 1 &&
        keys.filter((key) => key === 'actionCode').length <= 1 &&
        /^\d{1,64}$/.test(url.searchParams.get('invoiceNo') ?? '') &&
        (!url.searchParams.has('actionCode') ||
          (url.pathname === '/KRA-Portal/invoiceChk.htm' &&
            url.searchParams.get('actionCode') === 'loadPage'))
      )
    } catch {
      return false
    }
  })
const safeReceiptValues = z
  .object({
    cuReceiptNumber: safeReceiptNumber.optional(),
    kraQrUrl: safeKraUrl.optional(),
    fiscalizedAt: safeTimestamp.optional(),
  })
  .strict()
export const safeDocumentReconciliationSchema = receiptReconciliationSchema
  .extend({
    cuReceiptNumber: safeReceiptNumber.nullable(),
    invoiceNo: safeReceiptNumber.nullable(),
    kraUrl: safeKraUrl.nullable(),
    reason: z.literal('Source reconciliation explanation omitted from this response.'),
  })
  .strict()
const safeCommand = z.object({ command: safeCommandName }).strict()
const safeAttempt = z
  .object({
    attemptNumber: z
      .union([
        z.number().int().min(1).max(1000),
        z
          .string()
          .regex(/^\d{1,4}$/)
          .refine((value) => Number(value) >= 1 && Number(value) <= 1000),
      ])
      .optional(),
    status: safeFiscalStatus.optional(),
    startedAt: safeTimestamp.optional(),
    completedAt: safeTimestamp.optional(),
    commandSequence: z.array(safeCommand).max(1000).optional(),
  })
  .strict()

/** Strict browser DTO. It intentionally has no raw arguments, response, or error text. */
export const provisionalFiscalizationSchema = z
  .object({
    requestId: safeRequestId.optional(),
    status: safeFiscalStatus.optional(),
    executionStatus: safeFiscalStatus.optional(),
    deviceOutcome: safeFiscalStatus.optional(),
    kraTransmissionStatus: safeTransmissionStatus.optional(),
    writebackStatus: safeWritebackStatus.optional(),
    submittedAt: safeTimestamp.optional(),
    startedAt: safeTimestamp.optional(),
    completedAt: safeTimestamp.optional(),
    receiptConfirmed: z.boolean().optional(),
    requiresManualReview: z.boolean().optional(),
    cuReceiptNumber: safeReceiptNumber.optional(),
    kraQrUrl: safeKraUrl.optional(),
    fiscalizedAt: safeTimestamp.optional(),
    reconciliation: safeDocumentReconciliationSchema.optional(),
    snapshot: z
      .object({
        capturedAt: safeTimestamp.nullish(),
        lineItems: z
          .array(
            z
              .object({
                quantity: safeSnapshotDecimal,
                unitPrice: safeSnapshotDecimal,
              })
              .strict(),
          )
          .max(2000)
          .optional(),
      })
      .strict()
      .optional(),
    commandSequence: z.array(safeCommand).max(1000).optional(),
    deviceValues: safeReceiptValues.optional(),
    writebackValues: safeReceiptValues.optional(),
    attempts: z.array(safeAttempt).max(1000).optional(),
  })
  .strict()

export const provisionalDocumentRowUpstreamSchema = provisionalZohoDocumentSchema.extend({
  reconciliation: receiptReconciliationSchema.nullish(),
  fiscalizationRequest: provisionalFiscalizationUpstreamSchema.nullable().optional(),
})
export const provisionalDocumentRowSchema = provisionalZohoDocumentSchema.extend({
  reconciliation: safeDocumentReconciliationSchema.nullish(),
  fiscalizationRequest: provisionalFiscalizationSchema.nullable().optional(),
})
export type ProvisionalDocument = z.infer<typeof provisionalZohoDocumentSchema>
export type ProvisionalDocumentRow = z.infer<typeof provisionalDocumentRowSchema>
export type ProvisionalDocumentRowUpstream = z.infer<typeof provisionalDocumentRowUpstreamSchema>
export type ProvisionalFiscalization = z.infer<typeof provisionalFiscalizationSchema>
export type ProvisionalFiscalizationUpstream = z.infer<
  typeof provisionalFiscalizationUpstreamSchema
>

export function documentNumber(document: ProvisionalDocument, kind: 'invoice' | 'credit_note') {
  return kind === 'invoice' ? document.invoice_number : document.creditnote_number
}
export function zohoId(document: ProvisionalDocument, kind: 'invoice' | 'credit_note') {
  const id = kind === 'invoice' ? document.invoice_id : document.creditnote_id
  return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id) ? id : undefined
}

/** Preserve decimal strings without binary-float rounding or currency guessing. */
export function documentAmount(input: unknown) {
  if (typeof input !== 'string' && typeof input !== 'number') return '—'
  const raw = String(input)
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return '—'
  const [integer, fraction] = raw.split('.')
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${fraction === undefined ? '' : `.${fraction}`}`
}
export function documentDate(input: unknown, time = false) {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(input)) return '—'
  // Zoho source timestamps include compact offsets such as -0800.
  const normalized = time ? input.replace(/([+-]\d{2})(\d{2})$/, '$1:$2') : input
  if (time && !z.string().datetime({ offset: true }).safeParse(normalized).success) return '—'
  const date = new Date(normalized)
  if (!Number.isFinite(date.getTime())) return '—'
  if (!time && date.toISOString().slice(0, 10) !== input.slice(0, 10)) return '—'
  return new Intl.DateTimeFormat('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: time ? 'Africa/Nairobi' : 'UTC',
    ...(time ? ({ hour: '2-digit', minute: '2-digit', timeZoneName: 'short' } as const) : {}),
  }).format(date)
}
