import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import * as ts from 'typescript'
import { handleDashboardRequest, type ApiResponse } from './dashboard-gateway'
import { mockServiceHealth } from '../../src/features/api/mock-api-fixtures'
import {
  dashboardCreditNoteDetailBrowserSchema,
  dashboardInvoiceDetailBrowserSchema,
} from '../../src/features/api/schemas'

const token = 'mock+credential'
const authoritativeFixtureSource = readFileSync(
  new URL(
    '../../../../zoho-armco-handoff/phase-2e/phase-2b-dashboard-diagnostics.ts',
    import.meta.url,
  ),
  'utf8',
)
const authoritativeFixtureJavaScript = ts.transpile(authoritativeFixtureSource, {
  module: ts.ModuleKind.ESNext,
  target: ts.ScriptTarget.ES2022,
})
const { phase2bWireFixtures: wire } = await import(
  `data:text/javascript;base64,${Buffer.from(authoritativeFixtureJavaScript).toString('base64')}`
)
type WireDetail = Record<string, unknown> & {
  documentType: string
  attempts: Array<Record<string, unknown>>
  failureDiagnostic?: unknown
}
type WireFixture = Record<string, unknown> & {
  request?: WireDetail
  level?: string
  message?: string
}
type WireLogFixture = WireFixture & { level: string; message: string }
const typedWire = wire as Record<string, WireFixture> & {
  legacyOperationalLogEntry: WireLogFixture
  emittedInfoDerivedErrorLogEntry: WireLogFixture
  emittedInfoDerivedWarningLogEntry: WireLogFixture
  creditNoteAttemptDiagnostic: WireFixture & { request: WireDetail }
}
async function read(
  path: string,
  payload: unknown,
  upstreamResponse?: Response,
  fetchOverride?: typeof fetch,
) {
  const status = vi.fn()
  const json = vi.fn()
  const res: ApiResponse = {
    status(code) {
      status(code)
      return res
    },
    setHeader() {
      return res
    },
    json,
  }
  await handleDashboardRequest({ method: 'GET', url: '/api/dashboard/' + path, headers: {} }, res, {
    authorize: () => ({
      role: 'viewer',
      email: 'test@example.test',
      expiresAt: Date.now() + 60000,
    }),
    env: {
      DASHBOARD_UPSTREAM_BASE_URL: 'https://fixture.example.test',
      DASHBOARD_UPSTREAM_TOKEN: token,
    },
    fetch: fetchOverride ?? vi.fn().mockResolvedValue(upstreamResponse ?? Response.json(payload)),
  })
  return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] }
}

function errorResponseOfSize(size: number) {
  const prefix = '{"code":"REQUEST_REJECTED","filler":"'
  const suffix = '"}'
  const body = prefix + 'x'.repeat(size - prefix.length - suffix.length) + suffix
  if (Buffer.byteLength(body) !== size)
    throw new Error('Could not construct the requested byte size.')
  return new Response(body, {
    status: 503,
    headers: { 'content-type': 'application/json', 'content-length': String(size) },
  })
}

function successResponseOfSize(size: number) {
  const payload = structuredClone(mockServiceHealth)
  payload.observability = {
    source: 'in_process_observational_metrics',
    counters: {},
    jobs: {},
    httpDurationMs: { count: 0, sum: 0, buckets: {} },
  }
  const base = JSON.stringify(payload)
  const keyLength = size - Buffer.byteLength(base) - 4
  if (keyLength < 1) throw new Error('Target success response size is too small.')
  payload.observability.counters = { ['x'.repeat(keyLength)]: 0 }
  const body = JSON.stringify(payload)
  if (Buffer.byteLength(body) !== size)
    throw new Error('Could not construct the requested byte size.')
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'application/json', 'content-length': String(size) },
  })
}

const logs = 'logs?from=2026-12-18T00:00:00Z&to=2026-12-18T23:59:59Z'
const invoice = 'invoice?id=synthetic-invoice-request'
const creditNote = 'credit-note?id=synthetic-credit-note-request'
const documentId = 'synthetic-zoho-invoice'

function documentDetailPayload(fiscalizationRequest: Record<string, unknown>) {
  return {
    documentType: 'invoice',
    zohoDocumentId: documentId,
    document: {
      invoice_id: documentId,
      invoice_number: 'INV-SYNTHETIC-2F',
      customer_name: 'Synthetic customer',
      currency_code: 'KES',
      total: '116.00',
    },
    fiscalizationRequest,
    reconciliation: null,
  }
}

function sensitiveDocumentEvidence(sentinels: readonly string[]) {
  return {
    requestId: 'synthetic-fiscalization-request',
    status: 'FAILED',
    deviceResult: sentinels[0],
    errorCode: 'DEVICE_ERROR',
    errorMessage: sentinels[1],
    commandSequence: [
      {
        command: 'SellPLUfromExtDB',
        arguments: { customerPin: sentinels[2], devicePassword: sentinels[3] },
        response: sentinels[4],
        errorCode: 'DEVICE_ERROR',
        errorMessage: sentinels[5],
      },
    ],
    deviceValues: {
      cuSerialNumber: sentinels[12],
      cuReceiptNumber: '0000000000000000001',
      kraTransmissionResult: sentinels[6],
    },
    writebackValues: { cuSerialNumber: sentinels[13], result: sentinels[7] },
    attempts: [
      {
        attemptNumber: 1,
        status: 'FAILED',
        errorCode: 'DEVICE_ERROR',
        errorMessage: sentinels[8],
        commandSequence: [
          {
            command: 'CloseReceipt',
            arguments: { connectionString: sentinels[9] },
            response: sentinels[10],
            errorCode: 'DEVICE_ERROR',
            errorMessage: sentinels[11],
          },
        ],
      },
    ],
  }
}

describe('Phase 2B at the Dashboard BFF', () => {
  it.each([1_048_575, 1_048_576, 1_048_577])(
    'enforces the exact success response size boundary at %i bytes',
    async (size) => {
      const result = await read('services', null, successResponseOfSize(size))
      expect(result.status).toBe(size <= 1_048_576 ? 200 : 502)
      if (size > 1_048_576)
        expect(result.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
    },
  )

  it.each([16_383, 16_384, 16_385])(
    'enforces the exact error response size boundary at %i bytes',
    async (size) => {
      const result = await read('services', null, errorResponseOfSize(size))
      expect(result.status).toBe(503)
      expect(result.body).toMatchObject({
        error: {
          code: size <= 16_384 ? 'REQUEST_REJECTED' : 'UPSTREAM_UNAVAILABLE',
          upstreamStatus: 503,
        },
      })
    },
  )

  it('projects invoice snapshot identifiers to their verified formats', async () => {
    const payload = structuredClone(typedWire.invoiceRequestDiagnostic)
    const request = payload.request as Record<string, unknown>
    const snapshot = request['snapshot'] as { invoice: Record<string, unknown> }
    snapshot.invoice['invoiceNumber'] = 'OPAQUE-INVOICE-SNAPSHOT-ID-9adf71'
    snapshot.invoice['date'] = 'OPAQUE-INVOICE-SNAPSHOT-DATE-d91a03'
    snapshot.invoice['currency'] = 'Q7v9K2mA'

    const result = await read(invoice, payload)
    expect(result.status).toBe(200)
    const serialized = JSON.stringify(result.body)
    expect(serialized).not.toContain('OPAQUE-INVOICE-SNAPSHOT')
    const safe = dashboardInvoiceDetailBrowserSchema.parse(result.body)
    expect(safe.request.snapshot).toMatchObject({
      invoice: { invoiceNumber: null, date: null, currency: null },
    })
  })

  it('projects credit-note snapshot text to field-specific safe values', async () => {
    const payload = structuredClone(typedWire.creditNoteAttemptDiagnostic)
    const request = payload.request as Record<string, unknown>
    const snapshot = request['snapshot'] as {
      lines: Array<Record<string, unknown>>
      [key: string]: unknown
    }
    const sentinels = [
      'OPAQUE-CREDIT-SNAPSHOT-NUMBER-390a',
      'OPAQUE-CREDIT-SNAPSHOT-DATE-8301',
      'OPAQUE-CREDIT-SNAPSHOT-CURRENCY-24ff',
      'OPAQUE-CREDIT-SNAPSHOT-AMOUNT-76de',
      'OPAQUE-CREDIT-SNAPSHOT-LINE-QUANTITY-1ae8',
      'OPAQUE-CREDIT-SNAPSHOT-LINE-RATE-51ac',
      'OPAQUE-CREDIT-SNAPSHOT-LINE-TOTAL-6a55',
      'OPAQUE-CREDIT-SNAPSHOT-TAX-PERCENT-219a',
    ]
    snapshot.documentNumber = sentinels[0]
    snapshot.date = sentinels[1]
    snapshot.currency = sentinels[2]
    snapshot.amount = sentinels[3]
    Object.assign(snapshot.lines[0]!, {
      quantity: sentinels[4],
      rate: sentinels[5],
      lineAmount: sentinels[6],
      taxPercentage: sentinels[7],
    })

    const result = await read(creditNote, payload)
    expect(result.status).toBe(200)
    const serialized = JSON.stringify(result.body)
    for (const sentinel of sentinels) expect(serialized).not.toContain(sentinel)
    const safe = dashboardCreditNoteDetailBrowserSchema.parse(result.body)
    expect(safe.request.snapshot).toMatchObject({
      documentNumber: null,
      date: null,
      currency: null,
      amount: null,
      lines: [{ quantity: null, rate: null, lineAmount: null, taxPercentage: null }],
    })
    const valid = dashboardCreditNoteDetailBrowserSchema.parse(
      (await read(creditNote, typedWire.creditNoteAttemptDiagnostic)).body,
    )
    expect(valid.request.snapshot).toMatchObject({
      documentNumber: null,
      date: '2026-12-18',
      currency: 'KES',
      amount: '116.00',
      lines: [{ quantity: '1', rate: '100.00', lineAmount: '100.00', taxPercentage: '16' }],
    })
  })

  it('times out at 8 seconds while reading a body and clears the timer', async () => {
    vi.useFakeTimers()
    let bodyCancelled = false
    const transport: typeof fetch = vi.fn(async () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"partial":'))
        },
        cancel() {
          bodyCancelled = true
        },
      })
      return new Response(body, {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    try {
      let settled = false
      const pending = read('services', null, undefined, transport).then((result) => {
        settled = true
        return result
      })
      await Promise.resolve()
      await Promise.resolve()
      expect(transport).toHaveBeenCalledOnce()
      await vi.advanceTimersByTimeAsync(7_999)
      expect(settled).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      const result = await pending
      expect(result).toMatchObject({
        status: 504,
        body: { error: { code: 'UPSTREAM_TIMEOUT' } },
      })
      expect(bodyCancelled).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  for (const [name, payload] of Object.entries(typedWire)) {
    const requestDetail = payload.request
    if (!requestDetail) continue
    it('checks the complete wire envelope for ' + name, async () => {
      if (requestDetail.documentType === 'credit_note') {
        const result = await read(creditNote, payload)
        expect(result.status).toBe(200)
        const safe = dashboardCreditNoteDetailBrowserSchema.parse(result.body)
        expect(safe.request.requestId).toBe(requestDetail.requestId)
        expect(safe.request.documentType).toBe('credit_note')
        expect(safe.request.attempts.map((attempt) => attempt.attemptNumber)).toEqual(
          requestDetail.attempts.map((attempt) => attempt['attemptNumber']),
        )
        expect(safe.request.fiscalizationStatus).toBe(requestDetail.fiscalizationStatus)
      } else {
        const result = await read(invoice, payload)
        expect(result.status).toBe(200)
        const safe = dashboardInvoiceDetailBrowserSchema.parse(result.body)
        expect(safe.request.requestId).toBe(requestDetail.requestId)
        expect(safe.request.documentType).toBe('invoice')
        expect(safe.request.attempts.map((attempt) => attempt.attemptNumber)).toEqual(
          requestDetail.attempts.map((attempt) => attempt['attemptNumber']),
        )
        expect(safe.request.fiscalizationStatus).toBe(requestDetail.fiscalizationStatus)
      }
    })
  }

  it('rejects a server-held credential inside raw document evidence before projection', async () => {
    const payload = documentDetailPayload(
      sensitiveDocumentEvidence(Array(12).fill(token) as string[]),
    )
    const result = await read('documents/invoice?id=' + documentId, payload)
    expect(result).toMatchObject({
      status: 502,
      body: { error: { code: 'UPSTREAM_CONTRACT_ERROR' } },
    })
    expect(JSON.stringify(result.body)).not.toContain(token)
  })

  it.each(['documents/invoice', 'documents/invoices'] as const)(
    'projects synthetic sensitive evidence before returning the %s browser response',
    async (resource) => {
      const sentinels = [
        'SYNTHETIC_OAUTH_ACCESS_TOKEN_2F',
        'SYNTHETIC_OAUTH_REFRESH_TOKEN_2F',
        'Bearer SYNTHETIC_BEARER_TOKEN_2F',
        'Authorization: Bearer SYNTHETIC_AUTH_HEADER_2F',
        'SYNTHETIC_PASSWORD_2F',
        'SYNTHETIC_CUSTOMER_PIN_2F_12345678',
        'SYNTHETIC_DEVICE_CREDENTIAL_2F',
        'postgres://synthetic:secret@offline.test/db',
        '<ProviderResponse SYNTHETIC_RAW_PROVIDER_BODY_2F />',
        'SYNTHETIC_ARBITRARY_EXCEPTION_MESSAGE_2F',
        'SYNTHETIC_NESTED_METADATA_2F',
        'LONG_ERROR_SENTINEL_2F_' + 'x'.repeat(8_000),
        'SYNTHETIC_DEVICE_SERIAL_2F',
        'SYNTHETIC_WRITEBACK_SERIAL_2F',
      ]
      const evidence = sensitiveDocumentEvidence(sentinels)
      const payload =
        resource === 'documents/invoice'
          ? documentDetailPayload(evidence)
          : {
              page: 1,
              pageSize: 25,
              total: 1,
              hasMore: false,
              items: [
                {
                  invoice_id: documentId,
                  invoice_number: 'INV-SYNTHETIC-2F',
                  customer_name: 'Synthetic customer',
                  fiscalizationRequest: evidence,
                },
              ],
            }
      const result = await read(
        resource === 'documents/invoice'
          ? 'documents/invoice?id=' + documentId
          : 'documents/invoices?page=1&pageSize=25',
        payload,
      )
      expect(result.status, JSON.stringify(result.body)).toBe(200)
      const response = JSON.stringify(result.body)
      for (const sentinel of sentinels) expect(response).not.toContain(sentinel)
      expect(response).toContain('SellPLUfromExtDB')
    },
  )

  it('rejects a source document identity mismatch before evidence projection', async () => {
    const payload = {
      ...documentDetailPayload(sensitiveDocumentEvidence(Array(12).fill('SYNTHETIC') as string[])),
      zohoDocumentId: 'different-synthetic-id',
    }
    expect(await read('documents/invoice?id=' + documentId, payload)).toMatchObject({
      status: 502,
      body: { error: { code: 'UPSTREAM_CONTRACT_ERROR' } },
    })
  })

  it.each([
    ['http://verification.example.test/?invoiceNo=001', true],
    ['https://verification.example.test/?invoiceNo=90071992547409931235', true],
    ['https://verification.example.test/any/path?invoiceNo=' + '0'.repeat(64), true],
    ['https://verification.example.test/?invoiceNo=' + '0'.repeat(65), false],
    ['https://verification.example.test/', false],
    ['https://user:password@verification.example.test/?invoiceNo=001', false],
    ['https://verification.example.test/#invoiceNo=001', false],
    ['https://verification.example.test/?invoiceNo=001&extra=secret', false],
    ['https://verification.example.test/?invoiceNo=001&invoiceNo=002', false],
    ['https://itax.kra.go.ke/KRA-Portal/invoiceChk.htm?actionCode=loadPage&invoiceNo=001', true],
    [
      'https://itax.kra.go.ke/KRA-Portal/invoiceChk.htm?actionCode=loadPage&actionCode=loadPage&invoiceNo=001',
      false,
    ],
    ['https://verification.example.test/?actionCode=loadPage&invoiceNo=001', false],
  ])('projects receipt URL safely: %s', async (url, retained) => {
    const payload = documentDetailPayload({
      requestId: 'synthetic-fiscalization-request',
      status: 'FAILED',
      kraQrUrl: url,
    })
    const result = await read('documents/invoice?id=' + documentId, payload)
    expect(result.status).toBe(200)
    expect(result.body.fiscalizationRequest.kraQrUrl).toBe(retained ? url : undefined)
  })

  it('isolates malformed optional content without losing the attempt or original errors', async () => {
    const { request } = typedWire.creditNoteAttemptDiagnostic
    const bad = {
      request: {
        ...request,
        failureDiagnostic: { evidence: { nested: {} } },
        attempts: [{ ...request.attempts[0], failureDiagnostic: false }],
      },
    }
    const result = await read(creditNote, bad)
    expect(result.status).toBe(200)
    const safe = dashboardCreditNoteDetailBrowserSchema.parse(result.body)
    expect(safe.request.failureDiagnostic).toBeNull()
    expect(safe.request.attempts).toHaveLength(1)
    expect(safe.request.attempts[0]).toMatchObject({
      attemptNumber: request.attempts[0]?.attemptNumber,
      status: request.attempts[0]?.status,
      failureDiagnostic: null,
      errorCategory: 'device_rejection_40',
      errorDetails: null,
    })
  })

  it.each([token, encodeURIComponent(token), 'fixture.example.test'])(
    'fails closed before dropping protected optional data (%s)',
    async (secret) => {
      const { request } = typedWire.creditNoteAttemptDiagnostic
      const bad = { unexpected: { value: secret } }
      for (const [path, payload] of [
        [creditNote, { request: { ...request, failureDiagnostic: bad } }],
        [
          creditNote,
          {
            request: { ...request, attempts: [{ ...request.attempts[0], failureDiagnostic: bad }] },
          },
        ],
        [
          logs,
          { items: [{ ...typedWire.legacyOperationalLogEntry, metadata: bad }], nextCursor: null },
        ],
      ] as const) {
        const result = await read(path, payload)
        expect(result).toMatchObject({
          status: 502,
          body: { error: { code: 'UPSTREAM_CONTRACT_ERROR' } },
        })
        expect(JSON.stringify(result.body)).not.toContain(secret)
      }
    },
  )

  it.each([
    ['info', 'error', 'error', 200],
    ['info', 'error', 'info', 200],
    ['info', 'error', 'warning', 502],
    ['info', 'warning', 'warning', 200],
    ['info', 'warning', 'info', 200],
    ['info', 'warning', 'error', 502],
    ['error', 'warning', 'error', 200],
    ['error', 'warning', 'warning', 200],
    ['error', undefined, 'error', 200],
    ['debug', undefined, 'debug', 200],
    ['info', undefined, 'info', 200],
    ['info', 'invalid', 'info', 200],
    ['info', 'invalid', 'error', 502],
    ['error', 'info', 'info', 502],
    ['info', 'debug', 'debug', 502],
    ['debug', 'error', 'warning', 502],
  ] as const)(
    'emitted %s, derived %s, filter %s gives %i',
    async (level, operationalSeverity, filter, status) => {
      const item = {
        ...typedWire.legacyOperationalLogEntry,
        level,
        ...(operationalSeverity && { metadata: { operationalSeverity } }),
      }
      const result = await read(logs + '&level=' + filter, { items: [item], nextCursor: null })
      expect(result.status).toBe(status)
      if (status === 200) expect(result.body.items[0].level).toBe(level)
    },
  )

  it.each([
    typedWire.emittedInfoDerivedErrorLogEntry,
    typedWire.emittedInfoDerivedWarningLogEntry,
    typedWire.legacyOperationalLogEntry,
  ])('preserves emitted and valid metadata for $message', async (item) => {
    const payload = { items: [item], nextCursor: null }
    expect(await read(logs + '&level=' + item.level, payload)).toEqual({
      status: 200,
      body: payload,
    })
  })
  it('retains scoped identity and cursor checks independently of derived severity', async () => {
    const page = typedWire.documentScopedOperationalLogPage
    const filters = '&documentType=credit_note&documentNumber=CN-SYNTHETIC-001'
    expect(await read(logs + filters, page)).toEqual({ status: 200, body: page })
    expect((await read(logs + filters + '&requestId=another', page)).status).toBe(502)
    const next = typedWire.paginatedOperationalLogResponse
    expect(await read(logs + '&cursor=prior', next)).toEqual({ status: 200, body: next })
    expect((await read(logs + '&cursor=' + next.nextCursor, next)).status).toBe(502)
  })
})
