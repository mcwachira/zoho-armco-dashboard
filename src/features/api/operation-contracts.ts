import { z } from 'zod'
import { safeDiagnosticText } from './diagnostic-safety.js'

// These fields are enumerated explicitly in docs/dashboard-api-contract.md.
// Status and documentType are strings because that document does not enumerate
// the values returned by this read model.
const timestamp = z.string().datetime({ offset: true })
const eventMetadataValueSchema: z.ZodType<
  string | number | boolean | null | eventMetadataValue[] | { [key: string]: eventMetadataValue }
> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(eventMetadataValueSchema),
    z.record(z.string(), eventMetadataValueSchema),
  ]),
)

/** Read-only derived event DTO. Metadata is an allowlisted JSON projection. */
export const dashboardEventSchema = z
  .object({
    eventId: z.string().min(1),
    eventType: z.string().min(1),
    timestamp,
    documentType: z.string().nullable(),
    documentId: z.string().nullable(),
    requestId: z.string().nullable(),
    message: z.string(),
    metadata: z.record(z.string(), eventMetadataValueSchema),
  })
  .strict()

type eventMetadataValue =
  string | number | boolean | null | eventMetadataValue[] | { [key: string]: eventMetadataValue }

export const dashboardEventsPageSchema = z
  .object({
    page: z.number().int().positive(),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    items: z.array(dashboardEventSchema).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.items.length > value.pageSize || value.items.length > value.total)
      ctx.addIssue({ code: 'custom', message: 'Inconsistent pagination envelope.' })
  })

export const pendingOperationSchema = z
  .object({
    operationId: z.string().min(1).max(128),
    documentType: z.enum(['invoice', 'credit_note', 'INVOICE', 'CREDIT_NOTE']),
    documentId: z.string().min(1).max(128),
    requestId: z.string().min(1).max(128),
    operationType: z.literal('fiscalization'),
    status: z.enum([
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
      'MANUAL_REVIEW_REQUIRED',
      'WRITEBACK_PENDING',
      'RECONCILIATION_REQUIRED',
      'RECONCILING',
      'COMPLETED',
      'FAILED',
      'BLOCKED_CAPABILITY',
    ]),
    createdAt: timestamp,
    updatedAt: timestamp,
    nextRetryAt: timestamp.nullable(),
    attemptCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    retryableCandidate: z.boolean(),
  })
  .strict()

export const pendingOperationsPageSchema = z
  .object({
    page: z.number().int().positive().max(100),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    items: z.array(pendingOperationSchema).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.items.length > value.pageSize || value.items.length > value.total)
      ctx.addIssue({ code: 'custom', message: 'Inconsistent pagination envelope.' })
  })
const writebackFieldNames = z.array(z.string().max(256).transform(safeDiagnosticText)).nullable()
const writebackFieldSource = z
  .union([z.number().int().nonnegative(), writebackFieldNames])
  .nullable()
  .optional()

const writebackOperationUpstreamSchema = z
  .object({
    writebackId: z.string().min(1),
    documentType: z.enum(['invoice', 'credit_note', 'INVOICE', 'CREDIT_NOTE']),
    documentId: z.string().min(1),
    requestId: z.string().nullable(),
    status: z.string().min(1),
    errorCategory: z.string().max(128).transform(safeDiagnosticText).nullable(),
    retryCount: z.number().int().nonnegative().nullable(),
    providerExchangeCount: z.number().int().nonnegative().nullable(),
    nextRetryAt: timestamp.nullable(),
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: timestamp.nullable(),
    metrics: z
      .record(z.string(), z.union([z.string(), z.number().finite(), z.boolean(), z.null()]))
      .nullable()
      .optional(),
    errorDetails: z.string().max(500).transform(safeDiagnosticText).nullable().optional(),
    fieldsWritten: writebackFieldSource,
    fieldsRemaining: writebackFieldSource,
    manualInterventionRequired: z.boolean().nullable().optional(),
  })
  .strict()

/** Strict browser DTO with counts kept separate from optional field names. */
export const writebackOperationSchema = z
  .object({
    writebackId: z.string().min(1),
    documentType: z.enum(['invoice', 'credit_note', 'INVOICE', 'CREDIT_NOTE']),
    documentId: z.string().min(1),
    requestId: z.string().nullable(),
    status: z.string().min(1),
    errorCategory: z.string().nullable(),
    retryCount: z.number().int().nonnegative().nullable(),
    providerExchangeCount: z.number().int().nonnegative().nullable(),
    nextRetryAt: timestamp.nullable(),
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: timestamp.nullable(),
    errorDetails: z.string().max(500).nullable().optional(),
    fieldsWrittenCount: z.number().int().nonnegative().nullable().optional(),
    fieldsRemainingCount: z.number().int().nonnegative().nullable().optional(),
    fieldsWritten: writebackFieldNames.optional(),
    fieldsRemaining: writebackFieldNames.optional(),
    manualInterventionRequired: z.boolean().nullable().optional(),
  })
  .strict()

export const writebackOperationsUpstreamPageSchema = z
  .object({
    page: z.number().int().positive(),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    items: z.array(writebackOperationUpstreamSchema).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.items.length > value.pageSize || value.items.length > value.total)
      ctx.addIssue({ code: 'custom', message: 'Inconsistent pagination envelope.' })
  })

export const writebackOperationsPageSchema = z
  .object({
    page: z.number().int().positive(),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    items: z.array(writebackOperationSchema).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.items.length > value.pageSize || value.items.length > value.total)
      ctx.addIssue({ code: 'custom', message: 'Inconsistent pagination envelope.' })
  })

export function projectWritebackOperationsPage(value: unknown): WritebackOperationsPage {
  const upstream = writebackOperationsUpstreamPageSchema.parse(value)
  return writebackOperationsPageSchema.parse({
    ...upstream,
    items: upstream.items.map((upstreamOperation) => {
      const { fieldsWritten, fieldsRemaining, metrics, ...operation } = upstreamOperation
      void metrics
      return {
        ...operation,
        ...(fieldsWritten !== undefined
          ? {
              fieldsWrittenCount: typeof fieldsWritten === 'number' ? fieldsWritten : null,
              fieldsWritten: Array.isArray(fieldsWritten) ? fieldsWritten : null,
            }
          : {}),
        ...(fieldsRemaining !== undefined
          ? {
              fieldsRemainingCount: typeof fieldsRemaining === 'number' ? fieldsRemaining : null,
              fieldsRemaining: Array.isArray(fieldsRemaining) ? fieldsRemaining : null,
            }
          : {}),
      }
    }),
  })
}

export type WritebackOperation = z.infer<typeof writebackOperationSchema>
export type WritebackOperationsPage = z.infer<typeof writebackOperationsPageSchema>
