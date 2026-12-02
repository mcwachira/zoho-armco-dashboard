export const operationalLogsId = 'operational-logs'
export const logDocumentParams = {
  requestId: 'logRequestId',
  zohoDocumentId: 'logZohoDocumentId',
  correlationId: 'logCorrelationId',
  documentType: 'logDocumentType',
  documentNumber: 'logDocumentNumber',
} as const

export type DocumentLogContext = {
  [K in keyof typeof logDocumentParams]?: K extends 'documentType'
    ? 'invoice' | 'credit_note'
    : string | null
}

export function documentLogsPath(context: DocumentLogContext) {
  const params = new URLSearchParams()
  for (const field of Object.keys(logDocumentParams) as Array<keyof DocumentLogContext>) {
    const value = context[field]?.trim()
    if (value && value.length <= 128) params.set(logDocumentParams[field], value)
  }
  const query = params.toString()
  return `/events${query ? `?${query}` : ''}#${operationalLogsId}`
}
