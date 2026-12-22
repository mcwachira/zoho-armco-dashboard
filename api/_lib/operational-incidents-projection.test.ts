import { describe, expect, it } from 'vitest'
import {
  creditNoteFailureIncident,
  deviceLevelStuckReceiptIncident,
  explicitNullDiagnosticEvidenceIncident,
  enrichedInvoiceFailureIncident,
  historicalFailureThenSuccessAttemptFixture,
  historicalIncidentWithoutDiagnosticEvidence,
  legacyInvoiceFailureIncident,
  laterIndependentStuckReceiptEpisode,
  malformedOptionalEvidenceIncident,
  adversarialMalformedOptionalEvidenceIncident,
  resolvedStuckReceiptIncident,
  sensitiveIncidentSentinels,
  uncertainCreditNoteIncident,
  uncertainInvoiceIncident,
  writebackOnlyFailureDoesNotCreateIncidentFixture,
} from '../../src/features/api/__fixtures__/phase-3a-operational-incidents.dashboard'
import {
  operationalIncidentDiagnosticEvidenceSchema,
  operationalIncidentsPage,
  operationalIncidentsWirePage,
} from '../../src/features/api/notification-contracts'
import { projectOperationalIncidentsPage } from './operational-incidents-projection'

function page(...items: unknown[]) {
  return { page: 1, pageSize: 8, total: items.length, items }
}

describe('Phase 3A operational incident contract', () => {
  it('accepts authoritative legacy and enriched invoice and credit-note fixtures', () => {
    for (const incident of [
      deviceLevelStuckReceiptIncident,
      legacyInvoiceFailureIncident,
      enrichedInvoiceFailureIncident,
      creditNoteFailureIncident,
      uncertainInvoiceIncident,
      uncertainCreditNoteIncident,
    ]) {
      const wire = operationalIncidentsWirePage.parse(page(incident))
      expect(
        operationalIncidentsPage.safeParse(projectOperationalIncidentsPage(wire)).success,
      ).toBe(true)
    }
  })

  it('preserves legacy absent evidence and degrades null optional evidence to the safe legacy message', () => {
    const absentEvidence = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(historicalIncidentWithoutDiagnosticEvidence)),
    )
    expect(absentEvidence.items[0]?.diagnosticEvidence).toBeUndefined()

    const legacy = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(deviceLevelStuckReceiptIncident)),
    )
    expect(legacy.items[0]?.diagnosticEvidence).toBeUndefined()
    expect(legacy.items[0]?.device).toBe('a'.repeat(64))

    const nullEvidence = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(explicitNullDiagnosticEvidenceIncident)),
    )
    expect(nullEvidence.items[0]?.diagnosticEvidence).toBeUndefined()
    expect(nullEvidence.items[0]?.errorMessage).toBe(
      'Technical detail is unavailable for this historical incident; the underlying cause is not established.',
    )
  })

  it('accepts the exact authoritative malformed fixture and drops its evidence only', () => {
    const result = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(malformedOptionalEvidenceIncident)),
    )
    const item = result.items[0]!
    expect(item.id).toBe(malformedOptionalEvidenceIncident.id)
    expect(item.status).toBe('open')
    expect(item.document?.requestId).toBe('request-fixture-1')
    expect(item.diagnosticEvidence).toBeUndefined()
    expect(item.stage).toBeUndefined()
    expect(item.errorCode).toBeUndefined()
    expect(item.errorMessage).toBe(
      'Technical detail is unavailable for this historical incident; the underlying cause is not established.',
    )
    expect(JSON.stringify(result)).not.toContain('unknownNestedPayload')
    expect(JSON.stringify(result)).not.toContain('discard')
  })

  it.each([
    ['null evidence', null],
    ['missing version', { category: 'device_rejection' }],
    [
      'null version property',
      { ...enrichedInvoiceFailureIncident.diagnosticEvidence, version: null },
    ],
    ['unsupported version', { ...enrichedInvoiceFailureIncident.diagnosticEvidence, version: 2 }],
    [
      'numeric non-version value',
      { ...enrichedInvoiceFailureIncident.diagnosticEvidence, version: 1.5 },
    ],
    [
      'unsupported execution ownership field',
      { ...enrichedInvoiceFailureIncident.diagnosticEvidence, executionOwnership: 'IDLE' },
    ],
    ['string value', 'opaque-evidence-sentinel'],
    ['numeric value', 1],
  ])('degrades %s while retaining valid required incident identity', (_label, evidence) => {
    const source = {
      ...enrichedInvoiceFailureIncident,
      errorMessage: 'opaque-error-sentinel',
      diagnosticEvidence: evidence,
    }
    const result = projectOperationalIncidentsPage(operationalIncidentsWirePage.parse(page(source)))
    expect(result.items[0]?.id).toBe(enrichedInvoiceFailureIncident.id)
    expect(result.items[0]?.status).toBe(enrichedInvoiceFailureIncident.status)
    expect(result.items[0]?.diagnosticEvidence).toBeUndefined()
    expect(JSON.stringify(result)).not.toContain('opaque-error-sentinel')
  })

  it('rejects malformed required incident/envelope fields and unknown top-level fields', () => {
    expect(
      operationalIncidentsWirePage.safeParse(page({ ...enrichedInvoiceFailureIncident, id: '' }))
        .success,
    ).toBe(false)
    expect(
      operationalIncidentsWirePage.safeParse({
        ...page(enrichedInvoiceFailureIncident),
        extra: 'unknown envelope property',
      }).success,
    ).toBe(false)
    expect(
      operationalIncidentDiagnosticEvidenceSchema.safeParse({
        ...enrichedInvoiceFailureIncident.diagnosticEvidence,
        version: '1',
      }).success,
    ).toBe(false)
    const untrustedLegacyFields = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(
        page({
          ...deviceLevelStuckReceiptIncident,
          device: 'Tremol G03',
          stage: 'unsafe raw stage',
          errorCode: 'unsafe raw code',
        }),
      ),
    ).items[0]!
    expect(untrustedLegacyFields.device).toBeUndefined()
    expect(untrustedLegacyFields.stage).toBeUndefined()
    expect(untrustedLegacyFields.errorCode).toBeUndefined()
    expect(
      operationalIncidentDiagnosticEvidenceSchema.safeParse({
        ...enrichedInvoiceFailureIncident.diagnosticEvidence,
        unknownNested: { raw: 'never permitted' },
        executionOwnership: 'IDLE',
      }).success,
    ).toBe(false)
    expect(
      operationalIncidentsWirePage.safeParse(
        page({ ...enrichedInvoiceFailureIncident, status: 'closed' }),
      ).success,
    ).toBe(false)
  })

  it('preserves authoritative page ordering and does not invent execution ownership', () => {
    const newest = {
      ...enrichedInvoiceFailureIncident,
      id: 'incident-newest',
      detectedAt: '2026-12-20T10:00:00Z',
    }
    const older = {
      ...legacyInvoiceFailureIncident,
      id: 'incident-older',
      detectedAt: '2026-12-19T10:00:00Z',
    }
    const projected = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(newest, older)),
    )
    expect(projected.items.map(({ id }) => id)).toEqual(['incident-newest', 'incident-older'])
    expect(JSON.stringify(projected)).not.toContain('executionOwnership')
  })

  it('preserves zero result codes and keeps the two confidence fields independent', () => {
    const source = {
      ...enrichedInvoiceFailureIncident,
      diagnosticEvidence: {
        ...enrichedInvoiceFailureIncident.diagnosticEvidence,
        deviceResultCode: 0,
        causeConfidence: 'UNKNOWN',
        evidenceConfidence: 'CONFIRMED',
      },
    }
    const projected = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(source)),
    )
    expect(projected.items[0]?.diagnosticEvidence).toMatchObject({
      deviceResultCode: 0,
      evidenceConfidence: 'CONFIRMED',
      causeConfidence: 'UNKNOWN',
    })
  })

  it('keeps uncertainty and writeback state explicit without claiming non-issuance', () => {
    const projected = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(uncertainInvoiceIncident)),
    )
    expect(projected.items[0]?.diagnosticEvidence).toMatchObject({
      observedFailure: 'uncertain_attempt',
      fiscalOutcome: 'uncertain',
      reconciliationState: 'unknown',
      writebackState: 'unknown',
    })
    expect(projected.items[0]?.diagnosticEvidence?.explanation).toContain(
      'issuance or non-issuance is not established',
    )
  })

  it('drops evidence that does not match the incident attempt number', () => {
    const mismatch = {
      ...enrichedInvoiceFailureIncident,
      attemptNumber: 2,
      diagnosticEvidence: {
        ...enrichedInvoiceFailureIncident.diagnosticEvidence,
        attemptNumber: 1,
      },
    }
    const projected = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(page(mismatch)),
    )
    expect(projected.items[0]?.id).toBe(mismatch.id)
    expect(projected.items[0]?.attemptNumber).toBe(2)
    expect(projected.items[0]?.diagnosticEvidence).toBeUndefined()
    expect(projected.items[0]?.errorMessage).toContain('underlying cause is not established')
  })

  it('preserves historical attempt and independent receipt-episode identities', () => {
    expect(historicalFailureThenSuccessAttemptFixture.currentRequestStatus).toBe('Succeeded')
    expect(historicalFailureThenSuccessAttemptFixture.attempts[0]?.incidentId).toBe(
      'incident-history-1',
    )
    expect(historicalFailureThenSuccessAttemptFixture.attempts[1]?.incidentId).toBeNull()
    expect(writebackOnlyFailureDoesNotCreateIncidentFixture).toMatchObject({
      fiscalOutcome: 'confirmed',
      writebackState: 'failed',
      incident: null,
    })

    const result = projectOperationalIncidentsPage(
      operationalIncidentsWirePage.parse(
        page(resolvedStuckReceiptIncident, laterIndependentStuckReceiptEpisode),
      ),
    )
    expect(result.items.map(({ id }) => id)).toEqual([
      'incident-stuck-episode-1',
      'incident-stuck-episode-2',
    ])
    expect(result.items.map(({ status }) => status)).toEqual(['resolved', 'open'])
    expect(result.items.every(({ document }) => document === undefined)).toBe(true)
  })

  it('removes arbitrary raw values in malformed evidence, including unfamiliar sentinels', () => {
    const malformed = {
      ...adversarialMalformedOptionalEvidenceIncident,
      diagnosticEvidence: {
        version: 1,
        raw: Object.values(sensitiveIncidentSentinels),
      },
    }
    const output = JSON.stringify(
      projectOperationalIncidentsPage(operationalIncidentsWirePage.parse(page(malformed))),
    )
    for (const sentinel of Object.values(sensitiveIncidentSentinels)) {
      expect(output).not.toContain(sentinel)
    }
  })
})
