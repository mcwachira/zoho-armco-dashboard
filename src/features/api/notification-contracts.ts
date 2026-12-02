import { z } from 'zod'

const timestamp = z.string().datetime({ offset: true })
const identifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)
const label = z.string().trim().min(1).max(128)
const detail = z.string().trim().min(1).max(500)
const count = z.number().int().nonnegative()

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
  device: label.optional(),
  receiptOpen: z.boolean().optional(),
  stage: label.optional(),
  attemptNumber: z.number().int().positive().optional(),
  errorCode: label.optional(),
  errorMessage: detail.optional(),
  correlationId: identifier.optional(),
  delivery,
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

export type OperationalIncident = z.infer<typeof operationalIncident>
