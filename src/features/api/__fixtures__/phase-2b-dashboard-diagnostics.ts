import type { FiscalizationFailureDiagnostic } from '../failure-diagnostic.js'

const at = '2026-12-18T08:00:00.000Z'

const diagnostic = (
  category: FiscalizationFailureDiagnostic['category'],
  fields: Partial<FiscalizationFailureDiagnostic> = {},
): FiscalizationFailureDiagnostic => ({
  category,
  evidenceConfidence: 'CONFIRMED',
  causeConfidence: 'UNKNOWN',
  summary: 'A persisted operation failure is observed; its underlying cause is not established.',
  observedFailure: 'Synthetic recorded failure.',
  explanation: 'The record confirms the failure operation, not an undocumented cause.',
  guidance:
    'Review the associated attempt and follow existing reconciliation procedures where needed.',
  fiscalOutcome: 'not_confirmed',
  evidence: {},
  ...fields,
})

function invoiceDetail(
  input: {
    status?: 'Pending' | 'InProgress' | 'Succeeded' | 'Failed' | 'OutcomeUnknown'
    requestDiagnostic?: FiscalizationFailureDiagnostic | null
    attempts?: readonly Record<string, unknown>[]
    writeback?: Record<string, unknown> | null
    evidence?: Record<string, unknown> | null
  } = {},
) {
  return {
    request: {
      requestId: 'synthetic-invoice-request',
      documentType: 'invoice' as const,
      zohoDocumentId: 'synthetic-zoho-invoice',
      documentNumber: 'INV-SYNTHETIC-001',
      customerName: 'Synthetic Customer',
      amount: '116.00',
      currency: 'KES',
      fiscalizationStatus: input.status ?? 'Failed',
      transmissionStatus: input.evidence ? 'TRANSMISSION_CONFIRMED' : null,
      reconciliationStatus: null,
      writebackStatus: input.writeback?.['status'] === 'failed' ? 'failed' : 'not_attempted',
      confirmedReceiptEvidence: Boolean(input.evidence),
      receiptNumber: input.evidence ? '0000000000000000101' : null,
      qrCode: input.evidence
        ? 'https://itax.kra.go.ke/receipt?invoiceNo=0000000000000000101'
        : null,
      fiscalizedAt: input.evidence ? at : null,
      createdAt: at,
      updatedAt: at,
      attemptCount: input.attempts?.length ?? 0,
      lastError:
        input.status === 'Succeeded'
          ? null
          : { code: 'device_rejection_40', message: 'Synthetic G03 rejection.' },
      correlationId: 'synthetic-invoice-correlation',
      ...(input.requestDiagnostic !== undefined
        ? { failureDiagnostic: input.requestDiagnostic }
        : {}),
      snapshot: {
        invoice: {
          invoiceNumber: 'INV-SYNTHETIC-001',
          date: '2026-12-18',
          currency: 'KES',
          subtotal: '100.00',
          taxTotal: '16.00',
          total: '116.00',
          lines: [
            {
              description: 'Synthetic item',
              itemName: 'Synthetic item',
              quantity: '1',
              unitPrice: '100.00',
              lineTotal: '100.00',
            },
          ],
        },
      },
      attempts: input.attempts ?? [],
      evidence: input.evidence ?? null,
      etims: null,
      writeback: input.writeback ?? null,
      timeline: [],
    },
  }
}

function invoiceAttempt(
  attemptNumber: number,
  outcome: 'failed' | 'outcome_unknown' | 'succeeded',
  failureDiagnostic?: FiscalizationFailureDiagnostic | null,
) {
  return {
    attemptNumber,
    stage: 'device',
    outcome,
    startedAt: at,
    completedAt: at,
    receiptNumber: outcome === 'succeeded' ? '0000000000000000101' : null,
    qrCode:
      outcome === 'succeeded'
        ? 'https://itax.kra.go.ke/receipt?invoiceNo=0000000000000000101'
        : null,
    issuedAt: outcome === 'succeeded' ? at : null,
    errorCode: outcome === 'succeeded' ? null : 'device_rejection_40',
    errorMessage: outcome === 'succeeded' ? null : 'Synthetic recorded device response.',
    ...(failureDiagnostic !== undefined ? { failureDiagnostic } : {}),
  }
}

function creditNoteDetail(
  input: {
    state?: string
    requestDiagnostic?: FiscalizationFailureDiagnostic | null
    attempts?: readonly Record<string, unknown>[]
    evidence?: Record<string, unknown> | null
    writeback?: Record<string, unknown> | null
  } = {},
) {
  const issued = Boolean(input.evidence)
  return {
    request: {
      requestId: 'synthetic-credit-note-request',
      documentType: 'credit_note' as const,
      zohoDocumentId: 'synthetic-zoho-credit-note',
      documentNumber: 'CN-SYNTHETIC-001',
      customerName: null,
      amount: '116.00',
      currency: 'KES',
      fiscalizationStatus: input.state ?? 'FAILED',
      transmissionStatus: issued ? 'TRANSMISSION_CONFIRMED' : null,
      reconciliationStatus: issued ? 'CONFIRMED' : 'PENDING',
      writebackStatus: input.writeback?.['status'] === 'failed' ? 'failed' : 'not_attempted',
      confirmedReceiptEvidence: issued,
      receiptNumber: issued ? '0000000000000000201' : null,
      cuSerialNumber: issued ? 'SYNTHETIC-CU' : null,
      qrCode: issued ? 'https://itax.kra.go.ke/receipt?invoiceNo=0000000000000000201' : null,
      fiscalizedAt: issued ? at : null,
      createdAt: at,
      updatedAt: at,
      attemptCount: input.attempts?.length ?? 0,
      lastError:
        input.state === 'COMPLETED'
          ? null
          : { code: 'device_rejection_40', message: 'Synthetic G03 rejection.' },
      originalInvoice: {
        zohoInvoiceId: 'synthetic-zoho-original-invoice',
        invoiceNumber: 'INV-SYNTHETIC-ORIGINAL',
        cuReceiptNumber: '0000000000000000099',
      },
      ...(input.requestDiagnostic !== undefined
        ? { failureDiagnostic: input.requestDiagnostic }
        : {}),
      snapshot: {
        documentNumber: 'CN-SYNTHETIC-001',
        date: '2026-12-18',
        currency: 'KES',
        subtotal: '100.00',
        taxTotal: '16.00',
        amount: '116.00',
        lines: [
          {
            name: 'Synthetic item',
            quantity: '1',
            rate: '100.00',
            lineAmount: '100.00',
            taxName: 'General Rate',
            taxPercentage: '16',
            unit: 'EA',
          },
        ],
      },
      attempts: input.attempts ?? [],
      evidence: input.evidence ?? null,
      writeback: input.writeback ?? null,
      diagnostics: [],
    },
  }
}

function creditAttempt(
  attemptNumber: number,
  status: string,
  failureDiagnostic?: FiscalizationFailureDiagnostic | null,
) {
  return {
    attemptNumber,
    stage: 'CREDIT_NOTE_LINE',
    status,
    startedAt: at,
    completedAt: at,
    errorCategory: status === 'SUCCEEDED' ? null : 'device_rejection_40',
    errorDetails: status === 'SUCCEEDED' ? null : 'Synthetic command response.',
    deviceEvidence: [
      {
        command: 'SellPLUfromExtDB',
        status: status === 'SUCCEEDED' ? 'response_received' : 'command_error',
        stage: 'CREDIT_NOTE_LINE',
        errorCategory: status === 'SUCCEEDED' ? null : 'device_rejection_40',
      },
    ],
    ...(failureDiagnostic !== undefined ? { failureDiagnostic } : {}),
  }
}

const issuedInvoiceEvidence = {
  cuSerialNumber: 'SYNTHETIC-CU',
  cuInvoiceNumber: '0000000000000000101',
  cuReceiptNumber: '0000000000000000101',
  qrVerificationUrl: 'https://itax.kra.go.ke/receipt?invoiceNo=0000000000000000101',
  fiscalizedAtLocal: '2026-12-18T11:00:00',
  timeZone: 'Africa/Nairobi',
  fiscalizedAtUtc: at,
  evidenceSource: {
    cuSerialNumber: 'synthetic_fixture',
    cuInvoiceNumber: 'synthetic_fixture',
    cuReceiptNumber: 'synthetic_fixture',
    electronicJournal: 'synthetic_fixture',
    qrVerificationUrl: 'synthetic_fixture',
    fiscalizedAt: 'synthetic_fixture',
    transmissionStatus: 'synthetic_fixture',
  },
}

const issuedCreditNoteEvidence = {
  receiptNumber: '0000000000000000201',
  cuSerialNumber: 'SYNTHETIC-CU',
  qrCode: 'https://itax.kra.go.ke/receipt?invoiceNo=0000000000000000201',
  fiscalizedAt: at,
  transmissionStatus: 'TRANSMISSION_CONFIRMED',
  persistedEvidence: true as const,
}

const writebackFailed = {
  status: 'failed',
  writtenCustomFieldIds: [],
  errorCategory: 'provider_error',
  createdAt: at,
  updatedAt: at,
  completedAt: null,
  retryCount: 1,
}

const rejection = diagnostic('device_rejection', {
  causeConfidence: 'UNKNOWN',
  summary: 'The recorded device command was rejected; the underlying cause is unknown.',
  evidence: { commandName: 'SellPLUfromExtDB', parsedDeviceResultCode: 40 },
})

export const phase2bWireFixtures = {
  legacyInvoiceDetail: invoiceDetail(),
  legacyCreditNoteDetail: creditNoteDetail(),
  invoiceRequestDiagnostic: invoiceDetail({ requestDiagnostic: rejection }),
  invoiceAttemptDiagnostic: invoiceDetail({
    attempts: [invoiceAttempt(1, 'failed', rejection)],
  }),
  creditNoteRequestDiagnostic: creditNoteDetail({ requestDiagnostic: rejection }),
  creditNoteAttemptDiagnostic: creditNoteDetail({
    attempts: [creditAttempt(1, 'failed', rejection)],
  }),
  explicitNullDiagnostic: invoiceDetail({
    attempts: [invoiceAttempt(1, 'failed', null)],
  }),
  confirmedObservationUnknownCause: invoiceDetail({ requestDiagnostic: rejection }),
  explicitSyntheticPinEvidence: invoiceDetail({
    requestDiagnostic: diagnostic('customer_pin', {
      causeConfidence: 'CONFIRMED',
      summary: 'Synthetic explicit PIN failure evidence.',
      evidence: { errorCode: 'customer_pin_invalid' },
    }),
  }),
  existingHsCodeError: invoiceDetail({
    requestDiagnostic: diagnostic('hs_code', {
      causeConfidence: 'CONFIRMED',
      evidence: { errorCode: 'hs_code_invalid' },
    }),
  }),
  itemRegistrationRejection: creditNoteDetail({
    attempts: [
      creditAttempt(
        1,
        'failed',
        diagnostic('item_registration', {
          evidence: { commandName: 'SellPLUfromExtDB', stage: 'CREDIT_NOTE_LINE' },
        }),
      ),
    ],
  }),
  deviceResult40UnknownCause: creditNoteDetail({
    attempts: [creditAttempt(1, 'failed', rejection)],
  }),
  multipleIndependentHistoricalFailures: creditNoteDetail({
    attempts: [
      creditAttempt(
        1,
        'failed',
        diagnostic('item_registration', { evidence: { attemptNumber: 1 } }),
      ),
      creditAttempt(
        2,
        'outcome_unknown',
        diagnostic('receipt_opening', {
          fiscalOutcome: 'uncertain',
          evidence: { attemptNumber: 2 },
        }),
      ),
    ],
  }),
  successfulExecutionAfterEarlierFailure: invoiceDetail({
    status: 'Succeeded',
    evidence: issuedInvoiceEvidence,
    attempts: [invoiceAttempt(1, 'failed', rejection), invoiceAttempt(2, 'succeeded')],
  }),
  successfulCreditNoteAfterEarlierFailure: creditNoteDetail({
    state: 'COMPLETED',
    evidence: issuedCreditNoteEvidence,
    attempts: [creditAttempt(1, 'failed', rejection), creditAttempt(2, 'SUCCEEDED')],
  }),
  confirmedFiscalizationFailedWriteback: invoiceDetail({
    status: 'Succeeded',
    evidence: issuedInvoiceEvidence,
    writeback: writebackFailed,
    requestDiagnostic: diagnostic('writeback', {
      causeConfidence: 'CONFIRMED',
      fiscalOutcome: 'confirmed',
      writebackState: 'failed',
      summary: 'Fiscal issuance is confirmed; Zoho writeback failed.',
      guidance:
        'Use the existing writeback recovery procedure; do not repeat physical fiscalization.',
    }),
  }),
  uncertainFiscalOutcome: creditNoteDetail({
    state: 'RECONCILIATION_REQUIRED',
    requestDiagnostic: diagnostic('fiscal_evidence', {
      evidenceConfidence: 'CONFIRMED',
      causeConfidence: 'UNKNOWN',
      fiscalOutcome: 'uncertain',
      reconciliationState: 'PENDING',
    }),
    attempts: [creditAttempt(1, 'outcome_unknown')],
  }),
  syntheticSourceFiscalVatDiscrepancy: invoiceDetail({
    requestDiagnostic: diagnostic('tax_configuration', {
      evidenceConfidence: 'CONFIRMED',
      causeConfidence: 'UNKNOWN',
      summary: 'Synthetic evidence shows source VAT 16% and fiscal VAT 0%.',
      evidence: { sourceVatPercentage: 16, fiscalVatRate: 0 },
    }),
  }),
  validSixteenPercentWithCustomerHsCode: invoiceDetail(),
  missingOptionalDiagnosticEvidence: invoiceDetail({
    attempts: [
      invoiceAttempt(
        1,
        'failed',
        diagnostic('unknown', {
          evidenceConfidence: 'UNKNOWN',
          causeConfidence: 'UNKNOWN',
          fiscalOutcome: 'unknown',
          summary: 'No sufficient diagnostic metadata was recorded.',
          evidence: {},
        }),
      ),
    ],
  }),
  manyHistoricalAttemptsInvoiceDetail: invoiceDetail({
    attempts: Array.from({ length: 50 }, (_, index) =>
      invoiceAttempt(
        index + 1,
        'failed',
        diagnostic('device_rejection', {
          evidence: { attemptNumber: index + 1 },
        }),
      ),
    ),
  }),
  multipleCommandEvidenceCreditNoteDetail: creditNoteDetail({
    attempts: [
      {
        ...creditAttempt(1, 'failed', rejection),
        deviceEvidence: Array.from({ length: 50 }, (_, index) => ({
          command: `SyntheticCommand${index + 1}`,
          status: 'command_error',
          stage: 'CREDIT_NOTE_LINE',
          errorCategory: 'device_rejection_40',
        })),
      },
    ],
  }),
  maximumDiagnosticEvidenceInvoiceDetail: invoiceDetail({
    requestDiagnostic: diagnostic('device_rejection', {
      summary: 'S'.repeat(500),
      observedFailure: 'F'.repeat(500),
      explanation: 'E'.repeat(500),
      guidance: 'G'.repeat(500),
      evidence: {
        stage: 'S'.repeat(500),
        commandName: 'C'.repeat(500),
        errorCode: 'E'.repeat(500),
        errorCategory: 'E'.repeat(500),
        exceptionName: 'E'.repeat(500),
        exceptionMessage: 'E'.repeat(500),
        FPException: 'F'.repeat(500),
        finalCommandOutcome: 'F'.repeat(500),
        FPLibErrorCode: 'F'.repeat(500),
        STE1: 'S'.repeat(500),
        STE2: 'S'.repeat(500),
        sku: 'S'.repeat(500),
        itemName: 'I'.repeat(500),
        sourceTaxTreatment: 'S'.repeat(500),
        fiscalTaxTreatment: 'F'.repeat(500),
        suspectedCause: 'S'.repeat(500),
        parsedDeviceResultCode: 999_999,
        sourceVatPercentage: 999_999,
        fiscalVatRate: 999_999,
        customerHsCodePresent: 'present',
        existingOpenReceiptEvidence: 'observed_open',
        customerPinEvidence: 'invalid',
        attemptNumber: 999_999,
      },
    }),
  }),
  legacyOperationalLogEntry: {
    timestamp: at,
    service: 'middleware',
    level: 'error',
    message: 'Synthetic legacy error.',
    requestId: 'synthetic-invoice-request',
  },
  emittedInfoDerivedErrorLogEntry: {
    timestamp: at,
    service: 'middleware',
    level: 'info',
    message: 'Synthetic device command returned rejection.',
    requestId: 'synthetic-credit-note-request',
    metadata: {
      emittedLevel: 'info',
      operationalSeverity: 'error',
      finalCommandOutcome: 'rejected',
      parsedDeviceResultCode: 40,
    },
  },
  emittedInfoDerivedWarningLogEntry: {
    timestamp: at,
    service: 'middleware',
    level: 'info',
    message: 'Synthetic device command outcome is unknown.',
    requestId: 'synthetic-credit-note-request',
    metadata: {
      emittedLevel: 'info',
      operationalSeverity: 'warning',
      finalCommandOutcome: 'unknown',
    },
  },
  documentScopedOperationalLogPage: {
    items: [
      {
        timestamp: at,
        service: 'middleware',
        level: 'info',
        message: 'Synthetic failure detail.',
        documentType: 'credit_note',
        requestId: 'synthetic-credit-note-request',
        documentNumber: 'CN-SYNTHETIC-001',
      },
    ],
    nextCursor: null,
  },
  paginatedOperationalLogResponse: {
    items: [
      {
        timestamp: at,
        service: 'middleware',
        level: 'error',
        message: 'Synthetic command error.',
        documentType: 'invoice',
        requestId: 'synthetic-invoice-request',
        attemptNumber: 1,
        metadata: {
          commandName: 'SellPLUfromExtDB',
          executionStage: 'CREDIT_NOTE_LINE',
          operationalSeverity: 'error',
          parsedDeviceResultCode: 40,
        },
      },
    ],
    nextCursor: 'synthetic-cursor-next-page',
  },
} as const

export const phase2bFixtureProvenance = {
  allFixturesAreSynthetic: true,
  explicitPinErrorCodeEstablishedByProductionSource: false,
  sourceFiscalVatComparisonEstablishedByExistingDetailResponse: false,
  deviceResult40CauseEstablished: false,
  note: 'These are complete synthetic Middleware response examples, not production records.',
} as const
