// Middleware redacts before projection. Suppress the entire field if a credential,
// customer identifier, connection string or embedded payload still reaches us.
const protectedText = [
  /[a-z]\d{9}[a-z]/i,
  /\b(?:bearer|basic|zoho-oauthtoken)\s+\S|authorization\s*[:=]|(?:set-)?cookie\s*[:=]/i,
  /(?:access[ _-]?token|refresh[ _-]?token|id[ _-]?token|client[ _-]?secret|api[ _-]?key|password|passwd|secret|connection[ _-]?string|raw[ _-]?(?:response|payload)|provider[ _-]?(?:response|payload)|customer[ _-]?(?:name|email|phone))\b/i,
  /(?:^|\W)(?:token|pin|pwd|host|server|port|dsn|serialport|device(?:url|ip))["']?\s*[:=]\s*\S/i,
  /(?:[a-z][a-z\d+.-]*:\/\/|\b(?:\d{1,3}\.){3}\d{1,3}\b|\bCOM\d+\b|\/dev\/tty|\S+@\S+\.\S+)/i,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+|\{\s*"|<\/?[a-z][^>]*>/i,
]

export function safeDiagnosticText(value: string): string {
  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    // Plain messages may contain literal percentages.
  }
  return protectedText.some((pattern) => pattern.test(value) || pattern.test(decoded))
    ? '[redacted]'
    : value
}

/** Keep only the explicitly approved recorded ZFPLabServer message forms. */
export function safeRecordedFiscalizationMessage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 500) return undefined
  const normalized = value.trim()
  const resultCodeMessage = /^ZFPLabServer command failed with result code ([0-9]{1,4})\.$/.exec(
    normalized,
  )
  if (resultCodeMessage) return normalized
  const uncertainMutationMessage =
    /^ZFPLabServer may have processed the fiscal mutation; response outcome is uncertain \(ZFPLabServer rejection ([0-9]{1,4})\)\.$/.exec(
      normalized,
    )
  return uncertainMutationMessage ? normalized : undefined
}

/** Restrict diagnostic categories to known names and numeric device rejection codes. */
export function safeFiscalizationErrorCategory(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 128) return undefined
  const normalized = value.trim().toLowerCase()
  const categories = new Set([
    'customer_pin',
    'tax_configuration',
    'hs_code',
    'item_registration',
    'receipt_opening',
    'payment',
    'receipt_closing',
    'credit_note_reference',
    'financial_discrepancy',
    'device_rejection',
    'device_transport',
    'zoho_upstream',
    'fiscal_evidence',
    'reconciliation',
    'writeback',
    'unknown',
  ])
  return categories.has(normalized) || /^device_rejection_\d{1,4}$/.test(normalized)
    ? normalized
    : undefined
}
