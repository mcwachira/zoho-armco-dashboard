import {
  operationalIncidentDiagnosticEvidenceSchema,
  operationalIncidentsPage,
  type OperationalIncident,
  type OperationalIncidentsWirePage,
} from '../../src/features/api/notification-contracts.js'

const historicalEvidenceUnavailable =
  'Technical detail is unavailable for this historical incident; the underlying cause is not established.'

/**
 * Project the one additive, untrusted evidence field into the strict browser
 * contract. The caller must run protected-value checks against the original
 * parsed JSON before invoking this function.
 */
export function projectOperationalIncidentsPage(
  wire: OperationalIncidentsWirePage,
): ReturnType<typeof operationalIncidentsPage.parse> {
  const projected = {
    page: wire.page,
    pageSize: wire.pageSize,
    total: wire.total,
    items: wire.items.map((incident) => {
      const { diagnosticEvidence, ...legacy } = incident
      const safeLegacy = {
        ...legacy,
        device: legacy.device && /^[a-f0-9]{64}$/.test(legacy.device) ? legacy.device : undefined,
        stage:
          legacy.stage && /^[A-Z][A-Z0-9_]{0,39}$/.test(legacy.stage) ? legacy.stage : undefined,
        errorCode:
          legacy.errorCode && legacyCategories.has(legacy.errorCode) ? legacy.errorCode : undefined,
      }
      if (diagnosticEvidence === undefined) return safeLegacy

      const parsed = operationalIncidentDiagnosticEvidenceSchema.safeParse(diagnosticEvidence)
      const evidence = parsed.success ? parsed.data : null
      const documentMatches =
        !legacy.document ||
        (legacy.document.type === (evidence?.documentType ?? legacy.document.type) &&
          (!legacy.document.requestId || legacy.document.requestId === evidence?.requestId))
      const attemptMatches =
        !evidence ||
        legacy.attemptNumber === undefined ||
        legacy.attemptNumber === evidence.attemptNumber

      if (
        !evidence ||
        legacy.type !== 'fiscalization_failed' ||
        !documentMatches ||
        !attemptMatches
      ) {
        return {
          ...safeLegacy,
          stage: undefined,
          errorCode: undefined,
          errorMessage: historicalEvidenceUnavailable,
        }
      }

      return {
        ...safeLegacy,
        stage: evidence.processingStage,
        errorCode: evidence.category,
        errorMessage: evidence.explanation,
        diagnosticEvidence: evidence,
      }
    }),
  }
  return operationalIncidentsPage.parse(projected)
}

const legacyCategories = new Set([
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

export type ProjectedOperationalIncident = OperationalIncident
