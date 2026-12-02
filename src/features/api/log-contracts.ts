import { z } from 'zod'

const timestamp = z.string().datetime({ offset: true })
const field = z.string().trim().min(1).max(128)
const cursor = z.string().regex(/^[A-Za-z0-9._~-]{1,512}$/)
export const logServiceSchema = z.enum(['middleware', 'gateway'])
export const logLevelSchema = z.enum(['error', 'warning', 'info', 'debug'])

export const logDocumentFilterSchema = z.object({
  requestId: field.optional(),
  zohoDocumentId: field.optional(),
  correlationId: field.optional(),
  documentType: z.enum(['invoice', 'credit_note']).optional(),
  documentNumber: field.optional(),
})

export const dashboardLogsQuerySchema = logDocumentFilterSchema
  .extend({
    service: logServiceSchema.optional(),
    level: logLevelSchema.optional(),
    search: field.optional(),
    from: timestamp,
    to: timestamp,
    limit: z.number().int().min(1).max(100).default(25),
    cursor: cursor.optional(),
  })
  .strict()
  .refine(
    ({ from, to }) => {
      const span = Date.parse(to) - Date.parse(from)
      return span >= 0 && span <= 31 * 86_400_000
    },
    { message: 'Choose an ordered range of at most 31 days.' },
  )

const logEntrySchema = logDocumentFilterSchema
  .extend({
    timestamp,
    service: logServiceSchema,
    level: logLevelSchema.optional(),
    message: z.string().min(1).max(8192),
    errorCode: field.optional(),
    errorDetails: z.json().optional(),
    stackTrace: z.string().min(1).max(16384).optional(),
    stage: field.optional(),
    attemptNumber: z.number().int().positive().optional(),
    metadata: z.record(z.string(), z.json()).optional(),
  })
  .strict()

export const dashboardLogsPageSchema = z
  .object({ items: z.array(logEntrySchema).max(100), nextCursor: cursor.nullable() })
  .strict()

export type DashboardLogsQuery = z.output<typeof dashboardLogsQuerySchema>
export type DashboardLogsPage = z.output<typeof dashboardLogsPageSchema>
export type DashboardLogEntry = z.output<typeof logEntrySchema>
