import { z } from 'zod'
import { dashboardWritebackStatusSchema } from './schemas.js'

export const manualReconciliationSchema = z
  .object({
    requestId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
    documentType: z.enum(['invoice', 'credit_note']),
    confirmedReceiptEvidence: z.boolean(),
    writebackStatus: dashboardWritebackStatusSchema,
    message: z.string().trim().min(1).max(500),
  })
  .strict()
  .refine(
    (result) => result.confirmedReceiptEvidence || result.writebackStatus === 'not_attempted',
    { message: 'Writeback recovery requires confirmed receipt evidence.' },
  )

export type ManualReconciliationResult = z.infer<typeof manualReconciliationSchema>
