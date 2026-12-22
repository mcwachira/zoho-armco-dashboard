// Dashboard test adapter for the unchanged Phase 3A authoritative fixture:
// phase-3a/phase-3a-operational-incidents.ts
// SHA-256: 0957d0001394c8c814df0e33e4817250741ed55d1969788736aea0ebb12d165b
// The source imports Middleware-only types. These equivalent plain JSON values
// let Dashboard tests consume the contract without modifying that source.

const evidence = (overrides: Record<string, unknown> = {}) => ({
  version: 1,
  documentType: 'invoice',
  requestId: 'request-fixture-1',
  attemptId: 'attempt-fixture-1',
  attemptNumber: 1,
  startedAt: '2026-12-20T10:00:00.000Z',
  completedAt: '2026-12-20T10:01:00.000Z',
  category: 'device_rejection',
  evidenceConfidence: 'CONFIRMED',
  causeConfidence: 'UNKNOWN',
  observedFailure: 'terminal_failed_attempt',
  fiscalOutcome: 'unknown',
  reconciliationState: 'unknown',
  writebackState: 'unknown',
  explanation:
    'Persisted invoice attempt 1 ended in a failed state; this attempt does not establish receipt issuance or non-issuance.',
  guidance:
    "Review this attempt's persisted evidence and confirm the fiscal outcome before recovery.",
  ...overrides,
})

const base = {
  id: 'incident-fixture-1',
  type: 'fiscalization_failed',
  status: 'open',
  detectedAt: '2026-12-20T10:01:00.000Z',
  document: {
    type: 'invoice',
    number: 'INV-SYNTH-1',
    zohoDocumentId: '123456789',
    requestId: 'request-fixture-1',
  },
  attemptNumber: 1,
  delivery: { status: 'unavailable' },
}

export const legacyInvoiceFailureIncident = {
  ...base,
  errorMessage:
    'Technical detail is unavailable for this historical incident; the underlying cause is not established.',
}

export const enrichedInvoiceFailureIncident = {
  ...base,
  errorMessage: evidence().explanation,
  diagnosticEvidence: evidence(),
}

export const uncertainInvoiceIncident = {
  ...base,
  id: 'incident-fixture-uncertain-invoice',
  errorMessage:
    'Persisted invoice attempt 1 has an uncertain fiscal outcome; receipt issuance or non-issuance is not established.',
  diagnosticEvidence: evidence({
    observedFailure: 'uncertain_attempt',
    fiscalOutcome: 'uncertain',
    explanation:
      'Persisted invoice attempt 1 has an uncertain fiscal outcome; receipt issuance or non-issuance is not established.',
    guidance:
      'Check authoritative receipt and reconciliation evidence before deciding recovery; do not retry an uncertain fiscalization.',
  }),
}

export const creditNoteFailureIncident = {
  ...base,
  id: 'incident-fixture-credit-note',
  document: {
    type: 'credit_note',
    number: 'CN-SYNTH-1',
    zohoDocumentId: '987654321',
    requestId: 'request-cn-fixture-1',
  },
  diagnosticEvidence: evidence({
    documentType: 'credit_note',
    requestId: 'request-cn-fixture-1',
    attemptId: 'attempt-cn-fixture-1',
    originalInvoiceNumber: 'INV-SYNTH-0',
    originalZohoInvoiceId: '111222333',
  }),
}

export const uncertainCreditNoteIncident = {
  ...creditNoteFailureIncident,
  id: 'incident-fixture-uncertain-credit-note',
  diagnosticEvidence: evidence({
    documentType: 'credit_note',
    requestId: 'request-cn-fixture-1',
    attemptId: 'attempt-cn-fixture-1',
    observedFailure: 'uncertain_attempt',
    fiscalOutcome: 'uncertain',
    explanation:
      'Persisted credit note attempt 1 has an uncertain fiscal outcome; receipt issuance or non-issuance is not established.',
    guidance:
      'Check authoritative receipt and reconciliation evidence before deciding recovery; do not retry an uncertain fiscalization.',
  }),
}

export const historicalIncidentWithoutDiagnosticEvidence = {
  ...base,
  id: 'incident-fixture-historical-null',
  errorMessage:
    'Technical detail is unavailable for this historical incident; the underlying cause is not established.',
}

// Dashboard-generated edge case: the authoritative contract permits explicit null.
export const explicitNullDiagnosticEvidenceIncident = {
  ...historicalIncidentWithoutDiagnosticEvidence,
  diagnosticEvidence: null,
}

export const historicalFailureThenSuccessAttemptFixture = {
  requestId: 'request-history-1',
  attempts: [
    {
      attemptId: 'attempt-history-1',
      attemptNumber: 1,
      status: 'failed',
      incidentId: 'incident-history-1',
    },
    {
      attemptId: 'attempt-history-2',
      attemptNumber: 2,
      status: 'succeeded',
      incidentId: null,
    },
  ],
  currentRequestStatus: 'Succeeded',
}

export const writebackOnlyFailureDoesNotCreateIncidentFixture = {
  fiscalOutcome: 'confirmed',
  writebackState: 'failed',
  incident: null,
}

// Exact plain-JSON adapter of the untouched Phase 3A malformed fixture.
export const malformedOptionalEvidenceIncident = {
  ...base,
  diagnosticEvidence: {
    version: 1,
    category: 'device_rejection',
    unknownNestedPayload: { value: 'discard' },
  },
}

// Dashboard-generated adversarial variant. These synthetic strings do not occur in
// the authoritative fixture and exist solely to challenge the privacy boundary.
export const adversarialMalformedOptionalEvidenceIncident = {
  ...base,
  errorMessage: 'UNSAFE-OPAQUE-HISTORIC-ERROR-SENTINEL',
  stage: 'UNSAFE_STAGE_SENTINEL',
  errorCode: 'UNSAFE_CODE_SENTINEL',
  diagnosticEvidence: {
    version: 1,
    category: 'device_rejection',
    unknownNestedPayload: {
      credential: 'MICAH-UMBER-HELIUM-unfamiliar-credential-83fd',
    },
  },
}

export const deviceLevelStuckReceiptIncident = {
  id: 'incident-stuck-episode-1',
  type: 'stuck_receipt',
  status: 'open',
  detectedAt: '2026-12-20T10:03:00.000Z',
  device: 'a'.repeat(64),
  receiptOpen: true,
  errorMessage:
    'The fiscal device receipt remained open across qualifying observations; confirm device state before recovery.',
  delivery: { status: 'unavailable' },
}

export const resolvedStuckReceiptIncident = {
  ...deviceLevelStuckReceiptIncident,
  status: 'resolved',
  resolvedAt: '2026-12-20T10:05:00.000Z',
  receiptOpen: true,
}

export const laterIndependentStuckReceiptEpisode = {
  ...deviceLevelStuckReceiptIncident,
  id: 'incident-stuck-episode-2',
  detectedAt: '2026-12-20T11:00:00.000Z',
}

export const sensitiveIncidentSentinels = {
  bearer: 'Bearer synthetic-bearer-never-real-6c9c',
  unfamiliarCredential: 'MICAH-UMBER-HELIUM-opaque-secret-71e4',
  oauthAccess: 'synthetic-oauth-access-token-never-real',
  oauthRefresh: 'synthetic-oauth-refresh-token-never-real',
  password: 'synthetic-password-never-real',
  connectionString: 'postgresql://synthetic.invalid/test?password=never-real',
  url: 'https://synthetic.invalid/?access_token=opaque-never-real',
  pin: 'customerPin=synthetic-2468-never-real',
}
