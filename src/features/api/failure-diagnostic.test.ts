import { describe, expect, it } from 'vitest'
import { phase2bWireFixtures as wire } from './__fixtures__/phase-2b-dashboard-diagnostics.js'
import { failureDiagnosticSchema } from './failure-diagnostic.js'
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
