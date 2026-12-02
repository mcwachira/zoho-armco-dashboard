import type { DashboardLogEntry } from '../log-contracts'

export const middlewareLog = {
  timestamp: '2026-12-01T14:00:00.000Z',
  service: 'middleware',
  level: 'error',
  message: 'Zoho rejected the writeback',
  errorCode: 'ZOHO_RESPONSE_ERROR',
  errorDetails: { detail: 'Fixture response', status: 400 },
  stackTrace: 'Error: Example\n    at writeback (worker.js:12:1)',
  requestId: 'internal-request-17',
  zohoDocumentId: '1234567890123456789',
  correlationId: 'trace:writeback-7',
  documentType: 'credit_note',
  documentNumber: 'CN-17',
  stage: 'WRITEBACK',
  attemptNumber: 2,
  metadata: { operation: 'zoho-writeback' },
} satisfies DashboardLogEntry

export const gatewayLog = {
  timestamp: '2026-12-01T13:00:00.000Z',
  service: 'gateway',
  message: 'Gateway process started',
} satisfies DashboardLogEntry
