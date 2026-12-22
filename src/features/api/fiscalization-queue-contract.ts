import { z } from 'zod'

const queueItem = z
  .object({
    requestId: z.string().min(1).max(128),
    documentType: z.enum(['invoice', 'credit_note']),
    zohoDocumentId: z.string().min(1).max(128),
    documentNumber: z.string().max(128).nullable(),
    queueState: z.enum(['PENDING', 'CLAIMED', 'EXECUTING']),
    queueGeneration: z.number().int().positive(),
    acceptedAt: z.string().datetime({ offset: true }),
    fiscalizationStatus: z.string().min(1).max(128),
    outcomeVisibility: z.enum(['CONFIRMED', 'UNCERTAIN', 'NOT_CONFIRMED']),
    reconciliationStatus: z.string().max(128).nullable(),
    writebackStatus: z.string().max(128).nullable(),
    attemptCount: z.number().int().nonnegative(),
    waitingSeconds: z.number().int().nonnegative().nullable(),
    queuePosition: z.null(),
  })
  .strict()

export const fiscalizationQueuePageSchema = z
  .object({
    snapshotAt: z.string().datetime({ offset: true }),
    coverage: z.literal('DURABLE_QUEUE_ONLY_LEGACY_DIRECT_PATHS_MAY_NOT_APPEAR'),
    workerAvailability: z.literal('UNKNOWN'),
    currentlyExecuting: z.null(),
    counts: z
      .object({
        total: z.number().int().nonnegative(),
        pendingInvoices: z.number().int().nonnegative(),
        pendingCreditNotes: z.number().int().nonnegative(),
        claimed: z.number().int().nonnegative(),
        executionInProgressOrUncertain: z.number().int().nonnegative(),
      })
      .strict(),
    page: z.number().int().min(1).max(100),
    pageSize: z.number().int().min(1).max(20),
    totalPages: z.number().int().nonnegative().max(100),
    items: z.array(queueItem).max(20),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.items.length > value.pageSize)
      context.addIssue({ code: 'custom', path: ['items'], message: 'Too many queue items.' })
    if (value.counts.total < value.counts.pendingInvoices + value.counts.pendingCreditNotes)
      context.addIssue({ code: 'custom', path: ['counts'], message: 'Invalid pending totals.' })
    if (value.totalPages === 0 && (value.counts.total !== 0 || value.items.length !== 0))
      context.addIssue({
        code: 'custom',
        path: ['totalPages'],
        message: 'Invalid empty page count.',
      })
    if (value.totalPages > 0 && value.page > value.totalPages && value.items.length !== 0)
      context.addIssue({ code: 'custom', path: ['page'], message: 'Invalid returned page.' })
  })

export const fiscalizationQueueQuerySchema = z
  .object({
    page: z.number().int().min(1).max(100).default(1),
    pageSize: z.number().int().min(1).max(20).default(20),
  })
  .strict()

export type FiscalizationQueuePage = z.infer<typeof fiscalizationQueuePageSchema>
