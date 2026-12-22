import { describe, expect, it, vi } from 'vitest'
import { handleDashboardRequest, type ApiResponse } from './dashboard-gateway'
import { documentDetailSchema, documentPageSchema } from '../../src/features/api/document-contracts'
import {
  dashboardCreditNoteDetailBrowserSchema,
  dashboardCreditNotePageBrowserSchema,
  dashboardInvoiceDetailBrowserSchema,
  dashboardInvoicePageBrowserSchema,
} from '../../src/features/api/schemas'
import { mockCreditNotes, mockInvoices } from '../../src/features/api/mock-api-fixtures'
import { phase2bWireFixtures as wire } from '../../src/features/api/__fixtures__/phase-2b-dashboard-diagnostics'

const token = 'synthetic-bff-token-only'
const documentId = 'zoho-invoice-privacy-fixture'
const receiptNumber = '0110162170000105405'
const receiptUrl = `https://itax.kra.go.ke/receipt?invoiceNo=${receiptNumber}`

const sentinels = [
  'Bearer SYNTHETIC_ACCESS_TOKEN_7a4fc6c7',
  'Zoho-oauthtoken SYNTHETIC_REFRESH_TOKEN_f052928e',
  'SYNTHETIC_BEARER_CREDENTIAL_opaque-7c01',
  'SYNTHETIC_RANDOM_PASSWORD_b8f5e0c0a91f',
  'SYNTHETIC_OAUTH_REFRESH_SECRET_without_prefix_2e417d9c',
  'SYNTHETIC_DEVICE_PIN_839174',
  'SYNTHETIC_CONNECTION_STRING_user%3Apass%40host_51d4',
  'SYNTHETIC_UNKNOWN_PROVIDER_SECRET_7ad20b9e',
]

function detailPayload(overrides: Record<string, unknown> = {}) {
  return {
    documentType: 'invoice',
    zohoDocumentId: documentId,
    document: { invoice_id: documentId, invoice_number: 'INV-PRIVACY-001', status: 'sent' },
    fiscalizationRequest: {
      requestId: 'request-privacy-fixture',
      status: 'Failed',
      executionStatus: 'Failed',
      receiptConfirmed: false,
      writebackStatus: 'failed',
      cuReceiptNumber: receiptNumber,
      kraQrUrl: receiptUrl,
      fiscalizedAt: '2026-12-18T08:00:00.000Z',
      commandSequence: [
        {
          command: 'SellPLUfromExtDB',
          arguments: {
            arbitraryArgumentName: sentinels[0],
            opaqueConfigValue: sentinels[1],
            devicePin: sentinels[3],
          },
          response: JSON.stringify({ provider: { body: sentinels[2] } }),
          errorCode: 'SYNTHETIC_ERROR_CODE',
          errorMessage: `Unfamiliar exception detail: ${sentinels[5]}`,
        },
        {
          command: sentinels[5],
          arguments: { raw: sentinels[5] },
          response: sentinels[5],
        },
      ],
      deviceValues: {
        cuSerialNumber: sentinels[4],
        cuReceiptNumber: sentinels[4],
        kraQrUrl: `https://user:${sentinels[0]}@itax.kra.go.ke/receipt?invoiceNo=${receiptNumber}`,
        fiscalizedAt: sentinels[5],
        kraTransmissionResult: sentinels[2],
      },
      writebackValues: {
        cuSerialNumber: sentinels[4],
        cuReceiptNumber: receiptNumber,
        kraQrUrl: receiptUrl,
        fiscalizedAt: '2026-12-18T08:00:00.000Z',
        result: sentinels[2],
      },
      attempts: [
        {
          attemptNumber: 1,
          status: 'Failed',
          startedAt: '2026-12-18T07:59:00.000Z',
          completedAt: '2026-12-18T08:00:00.000Z',
          deviceResult: sentinels[2],
          errorCode: sentinels[0],
          errorMessage: sentinels[1],
          commandSequence: [
            {
              command: 'CloseReceipt',
              arguments: { unknownNestedCredential: sentinels[3] },
              response: sentinels[4],
              errorMessage: sentinels[5],
            },
          ],
        },
      ],
      reconciliation: {
        status: 'MATCH',
        cuReceiptNumber: receiptNumber,
        invoiceNo: receiptNumber,
        kraUrl: receiptUrl,
        reason: `Unrestricted reconciliation metadata ${sentinels[5]}`,
      },
      ...overrides,
    },
  }
}

async function readBff(path: string, payload: unknown) {
  const status = vi.fn()
  const json = vi.fn()
  const response: ApiResponse = {
    status(code) {
      status(code)
      return response
    },
    setHeader() {
      return response
    },
    json,
  }
  await handleDashboardRequest(
    { method: 'GET', url: `/api/dashboard/${path}`, headers: {} },
    response,
    {
      authorize: () => ({
        role: 'viewer',
        email: 'viewer@example.test',
        expiresAt: Date.now() + 60000,
      }),
      env: {
        DASHBOARD_UPSTREAM_BASE_URL: 'https://fixture.example.test',
        DASHBOARD_UPSTREAM_TOKEN: token,
      },
      fetch: vi.fn().mockResolvedValue(Response.json(payload)),
    },
  )
  return { status: status.mock.calls[0]?.[0], body: json.mock.calls[0]?.[0] as unknown }
}

describe('document technical evidence privacy projection', () => {
  it('projects invoice and credit-note list errors before BFF serialization', async () => {
    const invoiceSentinel = 'LIST-OPAQUE-INVOICE-SECRET-2ca0d4'
    const creditSentinel = 'LIST-OPAQUE-CREDIT-SECRET-7172e9'
    const invoicePage = {
      page: 1,
      pageSize: 25,
      total: 1,
      items: [
        { ...mockInvoices[1]!, lastError: { code: invoiceSentinel, message: invoiceSentinel } },
      ],
    }
    const creditPage = {
      page: 1,
      pageSize: 25,
      total: 1,
      items: [
        { ...mockCreditNotes[1]!, lastError: { code: creditSentinel, message: creditSentinel } },
      ],
    }
    const invoice = await readBff('invoices?page=1&pageSize=25', invoicePage)
    const credit = await readBff('credit-notes?page=1&pageSize=25', creditPage)
    expect(invoice.status).toBe(200)
    expect(credit.status).toBe(200)
    const invoiceBody = JSON.stringify(invoice.body)
    const creditBody = JSON.stringify(credit.body)
    expect(invoiceBody).not.toContain(invoiceSentinel)
    expect(creditBody).not.toContain(creditSentinel)
    expect(dashboardInvoicePageBrowserSchema.parse(invoice.body).items[0]?.lastError).toEqual({
      code: null,
      message: null,
    })
    expect(dashboardCreditNotePageBrowserSchema.parse(credit.body).items[0]?.lastError).toEqual({
      code: null,
      message: null,
    })
  })

  it('excludes unfamiliar and familiar sentinels from actual BFF detail response bytes while preserving safe evidence', async () => {
    const result = await readBff(`documents/invoice?id=${documentId}`, detailPayload())
    expect(result.status).toBe(200)

    const serialized = JSON.stringify(result.body)
    for (const sentinel of sentinels) expect(serialized).not.toContain(sentinel)

    const safe = documentDetailSchema.parse(result.body)
    expect(safe.document.invoice_number).toBe('INV-PRIVACY-001')
    expect(safe.fiscalizationRequest?.status).toBe('Failed')
    expect(safe.fiscalizationRequest?.executionStatus).toBe('Failed')
    expect(safe.fiscalizationRequest?.receiptConfirmed).toBe(false)
    expect(safe.fiscalizationRequest?.writebackStatus).toBe('failed')
    expect(safe.fiscalizationRequest?.cuReceiptNumber).toBe(receiptNumber)
    expect(safe.fiscalizationRequest?.kraQrUrl).toBe(receiptUrl)
    expect(safe.fiscalizationRequest?.commandSequence).toEqual([{ command: 'SellPLUfromExtDB' }])
    expect(safe.fiscalizationRequest?.attempts?.[0]).toMatchObject({
      attemptNumber: 1,
      status: 'Failed',
      commandSequence: [{ command: 'CloseReceipt' }],
    })
    expect(safe.fiscalizationRequest?.reconciliation).toMatchObject({
      status: 'MATCH',
      cuReceiptNumber: receiptNumber,
      invoiceNo: receiptNumber,
      kraUrl: receiptUrl,
    })
  })

  it('projects fiscalization evidence on collection rows before the BFF returns the page', async () => {
    const page = {
      page: 1,
      pageSize: 25,
      total: null,
      hasMore: false,
      items: [
        {
          invoice_id: documentId,
          invoice_number: 'INV-PRIVACY-001',
          fiscalizationRequest: detailPayload().fiscalizationRequest,
        },
      ],
    }
    const result = await readBff('documents/invoices?page=1&pageSize=25', page)
    expect(result.status).toBe(200)
    const serialized = JSON.stringify(result.body)
    for (const sentinel of sentinels) expect(serialized).not.toContain(sentinel)

    const safe = documentPageSchema.parse(result.body)
    expect(safe.items[0]?.fiscalizationRequest?.status).toBe('Failed')
    expect(safe.items[0]?.fiscalizationRequest?.commandSequence).toEqual([
      { command: 'SellPLUfromExtDB' },
    ])
  })

  it('omits unrestricted snapshot text while retaining validated numeric line values', async () => {
    const snapshotSentinels = {
      name: 'SYNTHETIC-SNAPSHOT-NAME-opaque-9c41e7',
      description: 'SYNTHETIC-SNAPSHOT-DESCRIPTION-opaque-40a8d2',
      hsCode: 'SYNTHETIC-SNAPSHOT-HS-CODE-opaque-13b7f0',
      quantity: 'SYNTHETIC-SNAPSHOT-QUANTITY-CREDENTIAL-6e0f42',
      unitPrice: 'SYNTHETIC-SNAPSHOT-UNIT-PRICE-CREDENTIAL-77ac13',
    }
    const base = detailPayload()
    const payload = {
      ...base,
      fiscalizationRequest: {
        ...base.fiscalizationRequest,
        snapshot: {
          capturedAt: '2026-12-18T08:00:00.000Z',
          lineItems: [
            {
              name: snapshotSentinels.name,
              description: snapshotSentinels.description,
              hsCode: snapshotSentinels.hsCode,
              quantity: snapshotSentinels.quantity,
              unitPrice: snapshotSentinels.unitPrice,
            },
          ],
        },
      },
    }

    const result = await readBff(`documents/invoice?id=${documentId}`, payload)
    expect(result.status).toBe(200)
    const serialized = JSON.stringify(result.body)
    for (const sentinel of Object.values(snapshotSentinels))
      expect(serialized).not.toContain(sentinel)

    const safeBrowserResponse = documentDetailSchema.parse(result.body)
    expect(safeBrowserResponse.fiscalizationRequest?.snapshot?.lineItems?.[0]).toEqual({})

    const validNumericValues = await readBff(`documents/invoice?id=${documentId}`, {
      ...base,
      fiscalizationRequest: {
        ...base.fiscalizationRequest,
        snapshot: {
          capturedAt: '2026-12-18T08:00:00.000Z',
          lineItems: [{ quantity: '2', unitPrice: '125.00' }],
        },
      },
    })
    expect(
      documentDetailSchema.parse(validNumericValues.body).fiscalizationRequest?.snapshot
        ?.lineItems?.[0],
    ).toEqual({ quantity: '2', unitPrice: '125.00' })
  })

  it.each([
    ['nested arbitrary argument object', { arbitrary: { deeper: sentinels[5] } }],
    ['array of untrusted objects', [{ credential: sentinels[4] }]],
    ['oversized evidence string', sentinels[0]!.repeat(2000)],
  ])('isolates malformed optional evidence without reflecting it (%s)', async (_name, badValue) => {
    const result = await readBff(
      `documents/invoice?id=${documentId}`,
      detailPayload({
        commandSequence: [{ command: 'SellPLUfromExtDB', arguments: { unsafe: badValue } }],
      }),
    )
    expect(result.status).toBe(200)
    const serialized = JSON.stringify(result.body)
    for (const sentinel of sentinels) expect(serialized).not.toContain(sentinel)
    expect(documentDetailSchema.parse(result.body).document.invoice_number).toBe('INV-PRIVACY-001')
  })

  it('projects invoice request errors and diagnostic prose before browser serialization', async () => {
    const sentinel = 'BRASS-VIOLET-LANTERN-924bc11e0dd3f544'
    const fixture = wire.invoiceRequestDiagnostic
    const upstream = {
      request: {
        ...fixture.request,
        lastError: { ...fixture.request.lastError!, message: sentinel },
      },
    }
    const result = await readBff(`invoice?id=${fixture.request.requestId}`, upstream)
    expect(result.status).toBe(200)
    expect(JSON.stringify(result.body)).not.toContain(sentinel)
    const safe = dashboardInvoiceDetailBrowserSchema.parse(result.body)
    expect(safe.request.lastError).toEqual({ code: null, message: null })
    expect(safe.request.fiscalizationStatus).toBe(fixture.request.fiscalizationStatus)
    expect(result.body).not.toMatchObject({ error: expect.anything() })
  })

  it('removes every opaque request diagnostic explanation while preserving structured outcomes', async () => {
    const fields = [
      ['summary', 'MARBLE-ORCHID-6a9016b2411e'],
      ['observedFailure', 'COPPER-MOON-73ac026dc619'],
      ['explanation', 'SILVER-FOREST-3ca63c08d44f'],
      ['guidance', 'INDIGO-COMET-b29a6128dc45'],
    ] as const
    const fixture = wire.invoiceRequestDiagnostic
    const base = fixture.request.failureDiagnostic!

    for (const [field, sentinel] of fields) {
      const diagnostic = { ...base, [field]: sentinel }
      const upstream = { request: { ...fixture.request, failureDiagnostic: diagnostic } }
      const result = await readBff(`invoice?id=${fixture.request.requestId}`, upstream)
      expect(result.status, `BFF status for diagnostic.${field}`).toBe(200)
      expect(JSON.stringify(result.body), `serialized diagnostic.${field}`).not.toContain(sentinel)
      const parsed = dashboardInvoiceDetailBrowserSchema.parse(result.body)
      expect(parsed.request.failureDiagnostic?.category).toBe(base.category)
      expect(parsed.request.failureDiagnostic?.causeConfidence).toBe(base.causeConfidence)
    }
  })

  it('projects credit-note request and attempt text while retaining attempt identity and outcome', async () => {
    const sentinel = 'BRASS-VIOLET-LANTERN-4fd11a082ebf3c95'
    const fixture = wire.creditNoteAttemptDiagnostic
    const attempt = fixture.request.attempts[0]! as {
      attemptNumber: number
      status: string
      errorDetails?: string | null
      deviceEvidence: Array<Record<string, unknown>>
    }
    const upstream = {
      request: {
        ...fixture.request,
        lastError: { ...fixture.request.lastError!, message: sentinel },
        attempts: [
          {
            ...attempt,
            errorDetails: sentinel,
            deviceEvidence: [
              {
                ...attempt.deviceEvidence[0],
                errorCategory: sentinel,
              },
            ],
          },
        ],
      },
    }
    const result = await readBff(`credit-note?id=${fixture.request.requestId}`, upstream)
    expect(result.status).toBe(200)
    expect(JSON.stringify(result.body)).not.toContain(sentinel)
    const parsed = dashboardCreditNoteDetailBrowserSchema.parse(result.body)
    expect(parsed.request.lastError).toEqual({ code: null, message: null })
    expect(parsed.request.attempts[0]?.attemptNumber).toBe(attempt.attemptNumber)
    expect(parsed.request.attempts[0]?.status).toBe(attempt.status)
    expect(parsed.request.attempts[0]?.errorDetails).toBeNull()
    expect(parsed.request.attempts[0]?.deviceEvidence[0]?.errorCategory).toBeNull()

    const rawCommandResponse = {
      request: {
        ...fixture.request,
        attempts: [
          {
            ...attempt,
            deviceEvidence: [
              {
                ...attempt.deviceEvidence[0],
                response: sentinel,
              },
            ],
          },
        ],
      },
    }
    const rejected = await readBff(
      `credit-note?id=${fixture.request.requestId}`,
      rawCommandResponse,
    )
    expect(rejected.status).toBe(502)
    expect(JSON.stringify(rejected.body)).not.toContain(sentinel)
  })
})
