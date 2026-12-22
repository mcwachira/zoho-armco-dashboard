import { z } from 'zod'
import { dashboardWritebackOperationStatusSchema } from './schemas.js'
import { safeDiagnosticText } from './diagnostic-safety.js'

const timestamp = z.string().datetime({ offset: true })
const message = z.string().max(4_000)
const safeMessage = message.transform(safeDiagnosticText)
const lastErrorSchema = z
  .object({
    code: z.string().max(128).optional(),
    category: z.string().max(128).optional(),
    message,
  })
  .nullable()

/** Allowlisted, request-scoped writeback result fields returned by the gateway. */
export const writebackRecoverySchema = z.object({
  status: dashboardWritebackOperationStatusSchema,
  requestId: z.string().min(1).max(128),
  invoiceId: z.string().nullable().optional(),
  creditNoteId: z.string().nullable().optional(),
  zohoDocumentId: z.string().nullable().optional(),
  correlationId: z.string().max(128).nullable().optional(),
  fieldsWritten: z.array(z.string().max(256)).optional(),
  updatedFields: z.array(z.string().max(256)).optional(),
  writtenCustomFieldIds: z.array(z.string().max(256)).optional(),
  remainingFields: z.array(z.string().max(256)).optional(),
  retryCount: z.number().int().nonnegative().optional(),
  lastAttemptAt: timestamp.nullable().optional(),
  nextRetryAt: timestamp.nullable().optional(),
  errorCategory: z.string().max(128).nullable().optional(),
  errorDetails: safeMessage.nullable().optional(),
  lastError: z.union([message, lastErrorSchema]).optional(),
  manualInterventionRequired: z.boolean().optional(),
  manualAttentionRequired: z.boolean().optional(),
})

/** Invoice GET may report that no persisted writeback is currently eligible. */
export const invoiceWritebackReadSchema = z.union([
  z
    .object({
      status: z.literal('not_eligible'),
      requestId: z.string().min(1).max(128),
      invoiceId: z.string().nullable(),
      updatedFields: z.array(z.string().max(256)),
      reason: safeMessage,
    })
    .strict(),
  writebackRecoverySchema,
])

/** Credit-note GET uses durable count fields, distinct from the list DTO and recovery POST DTO. */
export const creditNoteWritebackReadSchema = z.union([
  z
    .object({
      requestId: z.string().min(1).max(128),
      zohoCreditNoteId: z.string().min(1).max(128),
      fiscalizationStatus: z.string().min(1).max(128),
      status: dashboardWritebackOperationStatusSchema,
      creditNoteId: z.string().min(1).max(128),
      fieldsWritten: z.number().int().nonnegative(),
      updatedFields: z.array(z.string().max(256)),
      errorCategory: z.string().max(128).nullable(),
      errorDetails: safeMessage.nullable(),
      retryCount: z.number().int().nonnegative().nullable(),
      fieldsRemaining: z.number().int().nonnegative(),
      manualInterventionRequired: z.boolean(),
      lastAttemptAt: timestamp.nullable(),
      nextRetryAt: timestamp.nullable(),
    })
    .strict(),
  writebackRecoverySchema,
])

export const writebackReadSchema = z.union([
  invoiceWritebackReadSchema,
  creditNoteWritebackReadSchema,
])

export type WritebackRecovery = z.infer<typeof writebackRecoverySchema>
export type WritebackRead = z.infer<typeof writebackReadSchema>
