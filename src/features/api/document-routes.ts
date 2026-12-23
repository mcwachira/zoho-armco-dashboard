export type CanonicalDocumentKind = 'invoice' | 'credit_note'

/** Builds the Dashboard business-document route from a document type and Zoho ID. */
export function documentRoutePath(kind: string, zohoDocumentId: string | null | undefined) {
  const normalizedKind = kind
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  const route =
    normalizedKind === 'invoice'
      ? '/invoices'
      : normalizedKind === 'credit_note'
        ? '/credit-notes'
        : null
  const id = zohoDocumentId?.trim()
  return route && id ? `${route}?id=${encodeURIComponent(id)}` : null
}
