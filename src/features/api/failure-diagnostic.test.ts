import { describe, expect, it } from 'vitest'
import { phase2bWireFixtures as wire } from './__fixtures__/phase-2b-dashboard-diagnostics.js'
import { failureDiagnosticSchema, safeFailureDiagnosticSchema } from './failure-diagnostic.js'
import {
  dashboardInvoiceDetailSchema as invoice,
  dashboardCreditNoteDetailSchema as creditNote,
  dashboardInvoiceItemSchema,
  dashboardCreditNoteItemSchema,
} from './schemas.js'
import { mockInvoices, mockCreditNotes } from './mock-api-fixtures.js'

const diagnostic = wire.invoiceRequestDiagnostic.request.failureDiagnostic!

describe('Phase 2B execution detail fixtures', () => {
  for (const [name, fixture] of Object.entries(wire)) {
    if (!('request' in fixture)) continue
    if (fixture.request.documentType === 'credit_note') {
      it(`preserves the complete credit note response for ${name}`, () => {
        expect(creditNote.parse(fixture)).toStrictEqual(fixture)
      })
      continue
    }

    it(`accepts ${name} without compatibility fixture rewriting`, () => {
      expect(invoice.parse(fixture)).toStrictEqual(fixture)
    })
  }

  it('accepts untouched transferred Phase 2B invoice wire fixtures', async () => {
    const fixturePath =
      '/home/mcwachira/Projects/zoho-armco-handoff/phase-2e/phase-2b-dashboard-diagnostics.ts'
    const nodeProcess = (
      globalThis as unknown as {
        process: { getBuiltinModule(specifier: string): Record<string, unknown> }
      }
    ).process
    const filesystem = nodeProcess.getBuiltinModule('node:fs/promises')
    const crypto = nodeProcess.getBuiltinModule('node:crypto')
    const source = await (filesystem['readFile'] as (path: string) => Promise<Uint8Array>)(
      fixturePath,
    )
    const digest = (
      crypto['createHash'] as (algorithm: string) => {
        update(data: Uint8Array): { digest(encoding: string): string }
      }
    )('sha256')
      .update(source)
      .digest('hex')
    expect(digest).toBe('04eed725cdde0c76d43eea034491b616c8e8965e133b9c2a288125ce987a727b')
    const authoritativeModule = (await import(/* @vite-ignore */ fixturePath)) as {
      phase2bWireFixtures: typeof wire
    }
    for (const [name, fixture] of Object.entries(authoritativeModule.phase2bWireFixtures)) {
      if (!('request' in fixture) || fixture.request.documentType !== 'invoice') continue
      expect(invoice.parse(fixture), name).toStrictEqual(fixture)
    }
  })

  it('keeps 16% VAT without specific failure evidence unclassified', () => {
    const fixture = wire.validSixteenPercentWithCustomerHsCode
    // This named fixture has no HS field. Do not infer one from its name.
    expect(fixture).toStrictEqual(wire.legacyInvoiceDetail)
    expect(invoice.parse(fixture).request).not.toHaveProperty('failureDiagnostic')
  })

  it('does not add failure diagnostics to list contracts', () => {
    expect(
      dashboardInvoiceItemSchema.safeParse({ ...mockInvoices[0], failureDiagnostic: diagnostic })
        .success,
    ).toBe(false)
    expect(
      dashboardCreditNoteItemSchema.safeParse({
        ...mockCreditNotes[0],
        failureDiagnostic: diagnostic,
      }).success,
    ).toBe(false)
  })

  it('keeps both supported invoice snapshot forms strict and financial values as strings', () => {
    const authoritative = wire.legacyInvoiceDetail
    const { request } = authoritative
    expect(invoice.parse(authoritative).request.snapshot).toStrictEqual(request.snapshot)
    expect(
      invoice.safeParse({
        request: {
          ...request,
          snapshot: { ...request.snapshot, unexpected: true },
        },
      }).success,
    ).toBe(false)
    expect(
      invoice.safeParse({
        request: {
          ...request,
          snapshot: {
            invoice: {
              ...request.snapshot.invoice,
              total: '116.00 KES',
            },
          },
        },
      }).success,
    ).toBe(false)
    expect(
      invoice.safeParse({
        request: {
          ...request,
          snapshot: { present: true, valid: true, version: null, snapshotId: null, extra: 1 },
        },
      }).success,
    ).toBe(false)
  })

  it('keeps explicit null separate from absence at both levels', () => {
    const { request } = wire.explicitNullDiagnostic
    expect(invoice.parse({ request }).request).not.toHaveProperty('failureDiagnostic')
    const parsed = invoice.parse({ request: { ...request, failureDiagnostic: null } })
    expect(parsed.request.failureDiagnostic).toBeNull()
    expect(parsed.request.attempts[0]?.failureDiagnostic).toBeNull()
  })

  it('accepts only the authoritative diagnostic category union', () => {
    expect(
      failureDiagnosticSchema.parse({ ...diagnostic, category: 'customer_pin' }).category,
    ).toBe('customer_pin')
    for (const category of ['future_category', ' customer_pin ', '']) {
      expect(failureDiagnosticSchema.safeParse({ ...diagnostic, category }).success).toBe(false)
    }
  })

  it('keeps text sanitization consistent across prose, states and evidence', () => {
    const pin = 'A123456789B'
    const protectedText = 'Customer PIN ' + pin
    const parsed = failureDiagnosticSchema.parse({
      ...diagnostic,
      summary: protectedText,
      observedFailure: protectedText,
      explanation: protectedText,
      guidance: protectedText,
      reconciliationState: protectedText,
      writebackState: protectedText,
      evidence: { exceptionMessage: protectedText },
    })
    expect(JSON.stringify(parsed)).not.toContain(pin)
  })

  it('preserves the documented safe browser diagnostic prose and allowlisted evidence', () => {
    const parsed = safeFailureDiagnosticSchema.parse({
      ...diagnostic,
      evidence: {
        stage: 'CREDIT_NOTE_LINE',
        commandName: 'SellPLUfromExtDB',
        errorCode: 'device_rejection_40',
        errorCategory: 'device_rejection_40',
        exceptionName: 'TremolDeviceError',
        exceptionMessage: 'ZFPLabServer command failed with result code 40.',
        FPException: 'device-rejection',
        finalCommandOutcome: 'rejected',
        FPLibErrorCode: '0E',
        STE1: '30',
        STE2: '3E',
        itemName: 'TRANSPORT CHARGES',
        parsedDeviceResultCode: 40,
        attemptNumber: 1,
      },
    })
    expect(parsed.summary).toBe(diagnostic.summary)
    expect(parsed.observedFailure).toBe(diagnostic.observedFailure)
    expect(parsed.explanation).toBe(diagnostic.explanation)
    expect(parsed.guidance).toBe(diagnostic.guidance)
    expect(parsed.evidence).toMatchObject({
      commandName: 'SellPLUfromExtDB',
      parsedDeviceResultCode: 40,
      FPLibErrorCode: '0E',
      STE1: '30',
      STE2: '3E',
    })
  })

  it('accepts the documented finite numeric evidence values without arbitrary display bounds', () => {
    expect(
      safeFailureDiagnosticSchema.parse({
        ...diagnostic,
        evidence: {
          parsedDeviceResultCode: 999_999,
          sourceVatPercentage: 999_999,
          fiscalVatRate: 999_999,
          attemptNumber: 999_999,
        },
      }).evidence,
    ).toMatchObject({
      parsedDeviceResultCode: 999_999,
      sourceVatPercentage: 999_999,
      fiscalVatRate: 999_999,
      attemptNumber: 999_999,
    })
  })

  it('accepts corrected credit-note device outcomes and ordered modern command evidence while retaining legacy response support', () => {
    const base = wire.creditNoteAttemptDiagnostic
    const request = {
      ...base.request,
      deviceOutcome: {
        open: 'acknowledged',
        failingStage: 'CREDIT_NOTE_LINE',
        failedCommandTransmitted: null,
        closeAttempted: false,
        closeCommandTransmitted: false,
        receiptOutcome: 'unknown',
      },
      attempts: [
        {
          ...base.request.attempts[0]!,
          deviceEvidence: [
            {
              command: null,
              status: null,
              stage: 'CREDIT_NOTE_OPEN',
              errorCategory: null,
              commandName: 'OpenCreditNoteWithFreeCustomerData',
              outcome: 'response_received',
              httpStatus: 200,
              resultCode: 0,
            },
            {
              command: null,
              status: null,
              stage: 'CREDIT_NOTE_LINE',
              errorCategory: null,
              commandName: 'SellPLUfromExtDB',
              outcome: 'command_error',
              arguments: {
                NamePLU: 'TRANSPORT CHARGES',
                OptionVATClass: 'A',
                Price: '600',
                MeasureUnit: 'EA',
                VATGrRate: '16',
                Quantity: '1',
              },
              error: {
                name: 'TremolDeviceError',
                message: 'ZFPLabServer command failed with result code 40.',
                resultCode: 40,
                ste1: '30',
                ste2: '3E',
                fpLibErrorCode: '0E',
              },
            },
          ],
        },
      ],
    }
    const parsed = creditNote.parse({ request })
    expect(parsed.request.deviceOutcome).toEqual(request.deviceOutcome)
    expect(parsed.request.attempts[0]?.deviceEvidence).toEqual(request.attempts[0]?.deviceEvidence)
    expect(parsed.request.attempts[0]?.deviceEvidence?.[1]?.status).toBeNull()
    expect(parsed.request.attempts[0]?.deviceEvidence?.[1]?.outcome).toBe('command_error')
    expect(parsed.request.attempts[0]?.deviceEvidence?.[1]).not.toHaveProperty(
      'finalCommandOutcome',
    )
  })

  it('isolates malformed optional device metadata without dropping the request or attempts', () => {
    const { request } = wire.creditNoteAttemptDiagnostic
    const parsed = creditNote.parse({
      request: {
        ...request,
        deviceOutcome: { receiptOutcome: 'unknown', unexpected: 'not allowed' },
        attempts: [
          {
            ...request.attempts[0],
            deviceEvidence: [
              {
                command: null,
                status: null,
                stage: 'CREDIT_NOTE_LINE',
                errorCategory: null,
                arguments: { CustomerKraPin: 'sensitive' },
              },
            ],
          },
        ],
      },
    })
    expect(parsed.request.requestId).toBe(request.requestId)
    expect(parsed.request.deviceOutcome).toBeUndefined()
    expect(parsed.request.attempts).toHaveLength(1)
    expect(parsed.request.attempts[0]?.deviceEvidence).toBeUndefined()
  })

  it('retains exact numeric bounds including zero and fractional rates', () => {
    const evidence = {
      parsedDeviceResultCode: -1_000_000,
      attemptNumber: 1_000_000,
      fiscalVatRate: 0,
      sourceVatPercentage: 16.5,
    }
    expect(failureDiagnosticSchema.parse({ ...diagnostic, evidence }).evidence).toEqual(evidence)
  })

  it.each([
    { category: 12 },
    { category: '' },
    { evidenceConfidence: 'confirmed' },
    { causeConfidence: null },
    { fiscalOutcome: 'failed' },
    { summary: 'x'.repeat(501) },
    { observedFailure: null },
    { explanation: {} },
    { guidance: [] },
    { rawResponse: 'unexpected' },
    { evidence: null },
    ...[
      { extra: 'unpublished' },
      { stage: {} },
      { commandName: 'x'.repeat(501) },
      { attemptNumber: 0 },
      { attemptNumber: -1 },
      { attemptNumber: 1.5 },
      { attemptNumber: 1_000_001 },
      { parsedDeviceResultCode: 40.5 },
      { parsedDeviceResultCode: '40' },
      { sourceVatPercentage: NaN },
      { fiscalVatRate: Infinity },
      { sourceVatPercentage: -1_000_001 },
    ].map((evidence) => ({ evidence })),
  ])('isolates invalid optional diagnostics at both levels, case %#', (fields) => {
    const malformed = { ...diagnostic, ...fields }
    const { request } = wire.multipleIndependentHistoricalFailures
    const [first, second] = request.attempts
    const parsed = creditNote.parse({
      request: {
        ...request,
        failureDiagnostic: malformed,
        attempts: [{ ...first, failureDiagnostic: malformed }, second],
      },
    })
    expect(parsed.request).toStrictEqual({
      ...request,
      failureDiagnostic: null,
      attempts: [{ ...first, failureDiagnostic: null }, second],
    })
  })

  it('still rejects invalid required execution and attempt fields', () => {
    const { request } = wire.invoiceAttemptDiagnostic
    expect(
      invoice.safeParse({ request: { ...request, attemptCount: '1', failureDiagnostic: {} } })
        .success,
    ).toBe(false)
    expect(
      invoice.safeParse({
        request: {
          ...request,
          attempts: [{ ...request.attempts[0], startedAt: null, failureDiagnostic: {} }],
        },
      }).success,
    ).toBe(false)
    expect(invoice.safeParse({ request: { ...request, timeline: [{}] } }).success).toBe(false)
  })
})
