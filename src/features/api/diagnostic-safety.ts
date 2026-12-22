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
