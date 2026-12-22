import { describe, expect, it, vi } from 'vitest'
import { handleDashboardRequest, type GatewayDependencies } from './dashboard-gateway'
import { dashboardGatewayNamespace, dashboardReadRoutes } from './dashboard-contracts'
import {
  mockInvoices,
  mockInvoiceDetails,
  mockCreditNoteDetails,
  mockDeviceDiagnostics,
  mockManualReview,
  mockManualReviewCase,
} from '../../src/features/api/mock-api-fixtures'
import {
  adversarialMalformedOptionalEvidenceIncident,
  enrichedInvoiceFailureIncident,
  malformedOptionalEvidenceIncident,
  sensitiveIncidentSentinels,
} from '../../src/features/api/__fixtures__/phase-3a-operational-incidents.dashboard'
import { phase2bWireFixtures } from '../../src/features/api/__fixtures__/phase-2b-dashboard-diagnostics'
import {
  projectCreditNoteRequestDetail,
  projectInvoiceRequestDetail,
} from './request-detail-evidence-projection'

const token = 'fixture-only-dashboard-service-credential'
const env = {
  DASHBOARD_UPSTREAM_BASE_URL: 'https://gateway.example.test',
  DASHBOARD_UPSTREAM_TOKEN: token,
}

async function invoke(
  path: string,
  payload: unknown = {},
  method = 'GET',
  upstreamStatus = 200,
  role: 'admin' | 'operator' | 'viewer' | null = 'viewer',
) {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify(payload), { status: upstreamStatus }))
  let body: unknown
  let status = 200
  const headers: Record<string, string | string[]> = {}
  const response = {
    setHeader(name: string, value: string | string[]) {
      headers[name.toLowerCase()] = value
      return response
    },
    status(value: number) {
      status = value
      return response
    },
    json(value: unknown) {
      body = value
    },
  }
  const dependencies: GatewayDependencies = {
    env,
    fetch,
    authorize: (_request, response) => {
      if (role === null) {
        response.status(401).json({ error: { code: 'UNAUTHENTICATED' } })
        return null
      }
      return {
        email: `${role}@example.test`,
        role,
        expiresAt: Date.now() + 60000,
      }
    },
  }
  await handleDashboardRequest(
    { url: path, method, headers: { cookie: 'browser-cookie-not-forwarded' } },
    response,
    dependencies,
  )
  return { body, status, headers, fetch }
}

describe('read-only gateway contract boundary', () => {
  it('preserves the established namespace while the transferred route matrix is pending', () => {
    expect(dashboardGatewayNamespace).toBe('/api/dashboard')
  })
  it('contains only fixed Public Gateway roots and documented detail compatibility templates', () => {
    expect(
      [...new Set(Object.values(dashboardReadRoutes).flatMap((route) => route.path ?? []))].sort(),
    ).toEqual([
      '/credit-notes',
      '/credit-notes/{id}',
      '/device',
      '/documents/credit-notes',
      '/documents/credit-notes/{id}',
      '/documents/invoices',
      '/documents/invoices/{id}',
      '/events',
      '/fiscalization-queue',
      '/invoices',
      '/invoices/{id}',
      '/logs',
      '/manual-review',
      '/manual-review/{id}',
      '/operational-incidents',
      '/operations',
      '/overview',
      '/reconciliation',
      '/services',
      '/writebacks',
    ])
  })

  it('reads fixed operational incident history with the existing server bearer and bounded pagination', async () => {
    const path = '/api/dashboard/operational-incidents?page=1&pageSize=8'
    const page = { page: 1, pageSize: 8, total: 0, items: [] }
    const result = await invoke(path, page)
    expect(result.status).toBe(200)
    expect(result.body).toEqual(page)
    const [url, options] = result.fetch.mock.calls[0]!
    expect(url.toString()).toBe(`https://gateway.example.test${path}`)
    expect(options.headers.Authorization).toBe(`Bearer ${token}`)
    expect(JSON.stringify(options)).not.toContain('browser-cookie')

    const oversized = await invoke('/api/dashboard/operational-incidents?pageSize=21', page)
    expect(oversized.status).toBe(400)
    expect(oversized.fetch).not.toHaveBeenCalled()

    const mutation = await invoke(path, {}, 'POST')
    expect(mutation.status).toBe(405)
    expect(mutation.fetch).not.toHaveBeenCalled()
  })

  it.each(['admin', 'operator', 'viewer'] as const)(
    'allows the existing %s role to read incident history without mutation authority',
    async (role) => {
      const path = '/api/dashboard/operational-incidents?page=1&pageSize=8'
      const page = { page: 1, pageSize: 8, total: 0, items: [] }
      const read = await invoke(path, page, 'GET', 200, role)
      expect(read.status).toBe(200)
      expect(read.body).toEqual(page)
      expect(read.fetch).toHaveBeenCalledOnce()

      const mutation = await invoke(path, page, 'POST', 200, role)
      expect(mutation.status).toBe(405)
      expect(mutation.fetch).not.toHaveBeenCalled()
    },
  )

  it('preserves the established unauthenticated response and never forwards the incident request', async () => {
    const result = await invoke(
      '/api/dashboard/operational-incidents?page=1&pageSize=8',
      { page: 1, pageSize: 8, total: 0, items: [] },
      'GET',
      200,
      null,
    )
    expect(result.status).toBe(401)
    expect(result.body).toEqual({ error: { code: 'UNAUTHENTICATED' } })
    expect(result.fetch).not.toHaveBeenCalled()
  })

  it('validates enriched incidents and projects malformed optional evidence before serialization', async () => {
    const enriched = await invoke('/api/dashboard/operational-incidents?page=1&pageSize=8', {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [enrichedInvoiceFailureIncident],
    })
    expect(enriched.status).toBe(200)
    expect(enriched.body).toMatchObject({
      items: [
        {
          id: 'incident-fixture-1',
          diagnosticEvidence: { version: 1, documentType: 'invoice' },
        },
      ],
    })

    const malformed = await invoke('/api/dashboard/operational-incidents?page=1&pageSize=8', {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [malformedOptionalEvidenceIncident],
    })
    expect(malformed.status).toBe(200)
    expect(malformed.body).toMatchObject({
      items: [
        {
          id: malformedOptionalEvidenceIncident.id,
          document: { requestId: 'request-fixture-1' },
          errorMessage:
            'Technical detail is unavailable for this historical incident; the underlying cause is not established.',
        },
      ],
    })
    const serialized = JSON.stringify(malformed.body)
    expect(serialized).not.toContain('UNSAFE-OPAQUE-HISTORIC-ERROR-SENTINEL')
    expect(serialized).not.toContain('MICAH-UMBER-HELIUM-unfamiliar-credential-83fd')

    const adversarialMalformed = await invoke(
      '/api/dashboard/operational-incidents?page=1&pageSize=8',
      {
        page: 1,
        pageSize: 8,
        total: 1,
        items: [adversarialMalformedOptionalEvidenceIncident],
      },
    )
    expect(adversarialMalformed.status).toBe(200)
    expect(JSON.stringify(adversarialMalformed.body)).not.toContain(
      'UNSAFE-OPAQUE-HISTORIC-ERROR-SENTINEL',
    )
    expect(JSON.stringify(adversarialMalformed.body)).not.toContain(
      'MICAH-UMBER-HELIUM-unfamiliar-credential-83fd',
    )

    const configuredSecret = await invoke(
      '/api/dashboard/operational-incidents?page=1&pageSize=8',
      {
        page: 1,
        pageSize: 8,
        total: 1,
        items: [
          {
            ...malformedOptionalEvidenceIncident,
            diagnosticEvidence: { auth: token },
          },
        ],
      },
    )
    expect(configuredSecret.status).toBe(502)
    expect(JSON.stringify(configuredSecret.body)).not.toContain(token)
    for (const sentinel of Object.values(sensitiveIncidentSentinels)) {
      const result = await invoke('/api/dashboard/operational-incidents?page=1&pageSize=8', {
        page: 1,
        pageSize: 8,
        total: 1,
        items: [
          {
            ...malformedOptionalEvidenceIncident,
            diagnosticEvidence: { unknownNested: { value: sentinel } },
          },
        ],
      })
      expect(result.status).toBe(200)
      expect(JSON.stringify(result.body)).not.toContain(sentinel)
    }
  })

  it('preserves the existing requests alias without adding a gateway route', async () => {
    const page = { page: 2, pageSize: 10, total: 0, items: [] }
    const result = await invoke(
      '/api/dashboard/requests?page=2&pageSize=10&status=OutcomeUnknown',
      page,
    )
    expect(result.status).toBe(200)
    const [url, options] = result.fetch.mock.calls[0]!
    expect(url.pathname).toBe('/api/dashboard/invoices')
    expect(url.searchParams.get('status')).toBe('OutcomeUnknown')
    expect(options.headers.Authorization).toBe(`Bearer ${token}`)
    expect(options.method).toBe('GET')
    expect(JSON.stringify(options)).not.toContain('browser-cookie')
    expect(result.headers['cache-control']).toBe('no-store')
  })

  it('keeps capabilities unavailable until its own gateway contract is verified', async () => {
    const result = await invoke('/api/dashboard/capabilities')
    expect(result.status).toBe(503)
    expect(result.body).toMatchObject({
      error: { code: 'GATEWAY_ROUTE_UNAVAILABLE' },
    })
    expect(result.fetch).not.toHaveBeenCalled()
  })

  it('forwards manual-review pagination and validates empty and populated persisted pages', async () => {
    const empty = await invoke('/api/dashboard/manual-review?page=1&pageSize=8', {
      page: 1,
      pageSize: 8,
      total: 0,
      items: [],
    })
    expect(empty.status).toBe(200)
    expect(empty.body).toEqual({ page: 1, pageSize: 8, total: 0, items: [] })
    expect(empty.fetch.mock.calls[0]![0].toString()).toBe(
      'https://gateway.example.test/api/dashboard/manual-review?page=1&pageSize=8',
    )

    const item = mockManualReview.items[0]!
    const populated = await invoke('/api/dashboard/manual-review?page=2&pageSize=8&status=open', {
      page: 2,
      pageSize: 8,
      total: 9,
      items: [item],
    })
    expect(populated.status).toBe(200)
    expect(populated.body).toEqual({ page: 2, pageSize: 8, total: 9, items: [item] })
    expect(populated.fetch.mock.calls[0]![0].toString()).toBe(
      'https://gateway.example.test/api/dashboard/manual-review?page=2&pageSize=8&status=open',
    )
    expect(populated.fetch.mock.calls[0]![1].headers['X-Request-ID']).toBeTruthy()
    expect(populated.fetch.mock.calls[0]![1].headers.Authorization).toBe(`Bearer ${token}`)

    const invalid = await invoke('/api/dashboard/manual-review?page=1&pageSize=8', {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [{ ...item, unexpectedProperty: 'must-not-be-returned' }],
    })
    expect(invalid.status).toBe(502)
    expect(invalid.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
    expect(JSON.stringify(invalid.body)).not.toContain('must-not-be-returned')
  })

  it('validates manual-review case detail identity and preserves upstream not-found status', async () => {
    const item = mockManualReview.items[0]!
    const payload = mockManualReviewCase
    const success = await invoke(`/api/dashboard/manual-review-case?id=${item.id}`, payload)
    expect(success.status).toBe(200)
    expect(success.body).toEqual(payload)
    expect(success.fetch.mock.calls[0]![0].toString()).toBe(
      `https://gateway.example.test/api/dashboard/manual-review/${item.id}`,
    )
    expect(success.fetch.mock.calls[0]![1].headers['X-Request-ID']).toBeTruthy()

    const mismatch = await invoke(`/api/dashboard/manual-review-case?id=${item.id}`, {
      ...payload,
      id: 'different-case',
    })
    expect(mismatch.status).toBe(502)
    expect(mismatch.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })

    const incorrectlyWrapped = await invoke(`/api/dashboard/manual-review-case?id=${item.id}`, {
      reviewCase: payload,
    })
    expect(incorrectlyWrapped.status).toBe(502)
    expect(incorrectlyWrapped.body).toMatchObject({
      error: { code: 'UPSTREAM_CONTRACT_ERROR' },
    })

    const missing = await invoke(
      `/api/dashboard/manual-review-case?id=${item.id}`,
      { error: { code: 'NOT_FOUND', message: 'Manual-review case was not found.' } },
      'GET',
      404,
    )
    expect(missing.status).toBe(404)
    expect(missing.fetch).toHaveBeenCalledOnce()
  })

  it('keeps reconciliation locally blocked until its response schema is verified', async () => {
    expect(dashboardReadRoutes.reconciliation?.path).toBe('/reconciliation')
    const result = await invoke('/api/dashboard/reconciliation')
    expect(result.status).toBe(503)
    expect(result.body).toMatchObject({
      error: { code: 'CONTRACT_SCHEMA_UNAVAILABLE' },
    })
    expect(result.fetch).not.toHaveBeenCalled()
  })

  it('forwards and validates production-shaped pending operations', async () => {
    const items = [
      {
        operationId: 'operation-1001',
        documentType: 'invoice',
        documentId: '1462401000021687350',
        requestId: 'invoice-request-1001',
        operationType: 'fiscalization',
        status: 'Pending',
        createdAt: '2026-10-31T00:01:31.309Z',
        updatedAt: '2026-10-31T00:01:31.309Z',
        nextRetryAt: null,
        attemptCount: 0,
        retryableCandidate: true,
      },
      {
        operationId: 'operation-1002',
        documentType: 'credit_note',
        documentId: '1462401000024295095',
        requestId: 'credit-note-request-1002',
        operationType: 'fiscalization',
        status: 'MANUAL_REVIEW_REQUIRED',
        createdAt: '2026-11-05T06:49:13.600Z',
        updatedAt: '2026-11-06T07:41:28.968Z',
        nextRetryAt: null,
        attemptCount: 2,
        retryableCandidate: false,
      },
    ]
    const payload = { page: 1, pageSize: 25, total: 45, items }
    const result = await invoke('/api/dashboard/operations?page=1&pageSize=25', payload)
    expect(result.status).toBe(200)
    expect(result.body).toEqual(payload)
    expect(result.fetch).toHaveBeenCalledOnce()
    expect(result.fetch.mock.calls[0]![0].toString()).toBe(
      'https://gateway.example.test/api/dashboard/operations?page=1&pageSize=25',
    )
    expect(result.fetch.mock.calls[0]![1].method).toBe('GET')
  })

  it.each([
    'Pending',
    'MANUAL_REVIEW_REQUIRED',
    'WRITEBACK_PENDING',
    'Failed',
    'RECONCILIATION_REQUIRED',
    'OutcomeUnknown',
  ])('accepts the observed pending-operation status %s', async (status) => {
    const item = {
      operationId: 'operation-status-fixture',
      documentType: 'invoice',
      documentId: 'invoice-document-1',
      requestId: 'invoice-request-1',
      operationType: 'fiscalization',
      status,
      createdAt: '2026-11-05T06:49:13.600Z',
      updatedAt: '2026-11-06T07:41:28.968Z',
      nextRetryAt: null,
      attemptCount: 0,
      retryableCandidate: false,
    }
    const result = await invoke('/api/dashboard/operations?page=1&pageSize=25', {
      page: 1,
      pageSize: 25,
      total: 1,
      items: [item],
    })
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ items: [item] })
  })

  it('accepts an empty and paginated operations envelope', async () => {
    const payload = { page: 2, pageSize: 25, total: 45, items: [] }
    const result = await invoke('/api/dashboard/operations?page=2&pageSize=25', payload)
    expect(result.status).toBe(200)
    expect(result.body).toEqual(payload)
  })

  it('projects production numeric writeback counters without fabricating field names', async () => {
    const payload = {
      page: 1,
      pageSize: 25,
      total: 1915,
      items: [
        {
          writebackId: 'writeback-invoice-1',
          documentType: 'invoice',
          documentId: '1462401000021687350',
          requestId: 'invoice-request-1',
          status: 'succeeded',
          errorCategory: null,
          errorDetails: null,
          retryCount: 0,
          fieldsWritten: 6,
          fieldsRemaining: 0,
          manualInterventionRequired: false,
          providerExchangeCount: null,
          nextRetryAt: null,
          createdAt: '2026-12-22T09:46:35.089Z',
          updatedAt: '2026-12-22T09:46:36.915Z',
          completedAt: '2026-12-22T09:46:36.915Z',
        },
        {
          writebackId: 'writeback-credit-note-2',
          documentType: 'credit_note',
          documentId: '1462401000024295095',
          requestId: 'credit-note-request-2',
          status: 'succeeded',
          errorCategory: null,
          errorDetails: null,
          retryCount: null,
          fieldsWritten: 6,
          fieldsRemaining: 0,
          manualInterventionRequired: false,
          providerExchangeCount: 1,
          nextRetryAt: null,
          createdAt: '2026-12-22T08:45:07.274Z',
          updatedAt: '2026-12-22T08:45:08.225Z',
          completedAt: '2026-12-22T08:45:08.225Z',
        },
      ],
    }

    const result = await invoke('/api/dashboard/writebacks?page=1&pageSize=25', payload)
    expect(result.status).toBe(200)
    expect(result.fetch).toHaveBeenCalledOnce()
    expect(result.fetch.mock.calls[0]![0].toString()).toBe(
      'https://gateway.example.test/api/dashboard/writebacks?page=1&pageSize=25',
    )
    expect(result.body).toMatchObject({
      page: 1,
      pageSize: 25,
      total: 1915,
      items: [
        {
          retryCount: 0,
          providerExchangeCount: null,
          fieldsWrittenCount: 6,
          fieldsRemainingCount: 0,
          fieldsWritten: null,
          fieldsRemaining: null,
        },
        {
          retryCount: null,
          providerExchangeCount: 1,
          fieldsWrittenCount: 6,
          fieldsRemainingCount: 0,
          fieldsWritten: null,
          fieldsRemaining: null,
        },
      ],
    })
  })

  it('rejects malformed operation records and pagination', async () => {
    const invalidItem = {
      operationId: 'operation-1',
      documentType: 'delivery_note',
      documentId: 'document-1',
      requestId: 'request-1',
      operationType: 'fiscalization',
      status: 'Pending',
      createdAt: 'not-a-timestamp',
      updatedAt: '2026-11-06T07:41:28.968Z',
      nextRetryAt: null,
      attemptCount: -1,
      retryableCandidate: true,
    }
    const result = await invoke('/api/dashboard/operations?page=1&pageSize=25', {
      page: 1,
      pageSize: 25,
      total: 1,
      items: [invalidItem],
    })
    expect(result.status).toBe(502)
    expect(result.body).toMatchObject({
      error: { code: 'UPSTREAM_CONTRACT_ERROR' },
    })
  })

  it('forwards paginated events and validates nullable identities and metadata', async () => {
    const event = {
      eventId: 'event-1',
      eventType: 'invoice_attempt_completed',
      timestamp: '2026-11-20T10:00:00.000Z',
      documentType: 'invoice',
      documentId: 'document-1',
      requestId: null,
      message: 'Invoice attempt completed.',
      metadata: { attemptNumber: 1, confirmed: true, optional: null },
    }
    const payload = { page: 1, pageSize: 25, total: 1, items: [event] }
    const valid = await invoke(
      '/api/dashboard/events?page=1&pageSize=25&documentType=invoice',
      payload,
    )
    expect(valid.status).toBe(200)
    expect(valid.body).toEqual(payload)
    expect(valid.fetch).toHaveBeenCalledOnce()
    expect(valid.fetch.mock.calls[0]![0].toString()).toBe(
      'https://gateway.example.test/api/dashboard/events?page=1&pageSize=25&documentType=invoice',
    )

    const invalid = await invoke('/api/dashboard/events?page=1&pageSize=25', {
      page: 1,
      pageSize: 25,
      total: 1,
      items: [{ ...event, timestamp: 2 }],
    })
    expect(invalid.status).toBe(502)
    expect(invalid.body).toMatchObject({
      error: {
        code: 'UPSTREAM_CONTRACT_ERROR',
        validationIssues: [{ path: 'items.0.timestamp', expected: 'string', actual: 'number' }],
      },
    })
  })

  it('forwards credit-note detail using the internal request ID and validates identity', async () => {
    const payload = Object.values(mockCreditNoteDetails)[0]!
    const requestId = payload.request.requestId
    const valid = await invoke(`/api/dashboard/credit-note?id=${requestId}`, payload)
    expect(valid.status).toBe(200)
    expect(valid.body).toEqual(payload)
    expect(valid.fetch.mock.calls[0]![0].pathname).toBe(`/api/dashboard/credit-notes/${requestId}`)

    const mismatch = await invoke(`/api/dashboard/credit-note?id=${requestId}`, {
      request: { ...payload.request, requestId: 'different-request' },
    })
    expect(mismatch.status).toBe(502)
    expect(mismatch.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
  })

  it('reads persisted writebacks through the confirmed gateway root with validated filters', async () => {
    const item = {
      writebackId: 'writeback-1',
      documentType: 'invoice',
      documentId: 'zoho-1',
      requestId: 'request-1',
      status: 'failed',
      errorCategory: 'provider_unavailable',
      retryCount: 2,
      providerExchangeCount: 3,
      nextRetryAt: null,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-02T00:00:00.000Z',
      completedAt: null,
    }
    const payload = { page: 1, pageSize: 1, total: 1, items: [item] }
    const result = await invoke(
      '/api/dashboard/writebacks?page=1&pageSize=1&status=failed&documentType=invoice',
      payload,
    )
    expect(result.status).toBe(200)
    expect(result.body).toEqual(payload)
    expect(result.fetch.mock.calls[0]![0].toString()).toBe(
      'https://gateway.example.test/api/dashboard/writebacks?page=1&pageSize=1&documentType=invoice&status=failed',
    )
    const unsafe = await invoke('/api/dashboard/writebacks?pageSize=1', {
      ...payload,
      items: [{ ...item, authorization: 'withheld-provider-credential' }],
    })
    expect(unsafe.status).toBe(502)
    expect(JSON.stringify(unsafe.body)).not.toContain('withheld-provider-credential')
  })

  it('reads passive device diagnostics with the existing explicit validator', async () => {
    const result = await invoke('/api/dashboard/device', mockDeviceDiagnostics)
    expect(result.status).toBe(200)
    expect(result.fetch.mock.calls[0]![0].pathname).toBe('/api/dashboard/device')
    expect(result.body).toEqual(mockDeviceDiagnostics)
    const incompatible = await invoke('/api/dashboard/device', { state: 'healthy' })
    expect(incompatible.status).toBe(502)
    expect(incompatible.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
  })

  it('forwards invoice detail using the fiscalization request ID and validates the response identity', async () => {
    const payload = phase2bWireFixtures.legacyInvoiceDetail
    const id = payload.request.requestId
    const result = await invoke(`/api/dashboard/invoice?id=${encodeURIComponent(id)}`, payload)
    expect(result.status).toBe(200)
    expect(result.body).toEqual(projectInvoiceRequestDetail(payload))
    expect(result.fetch.mock.calls[0]![0].pathname).toBe(`/api/dashboard/invoices/${id}`)
    expect(result.fetch.mock.calls[0]![1].method).toBe('GET')
    expect(result.fetch.mock.calls[0]![1].headers.Authorization).toBe(`Bearer ${token}`)
    expect(result.fetch.mock.calls[0]![1].headers['X-Request-ID']).toBeTruthy()

    const mismatch = await invoke(`/api/dashboard/invoice?id=${encodeURIComponent(id)}`, {
      request: { ...payload.request, requestId: 'different-request' },
    })
    expect(mismatch.status).toBe(502)
    expect(mismatch.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })

    const missing = await invoke(
      `/api/dashboard/invoice?id=${encodeURIComponent(id)}`,
      { error: { code: 'NOT_FOUND', message: 'Fiscalization request was not found.' } },
      'GET',
      404,
    )
    expect(missing.status).toBe(404)
    expect(missing.fetch).toHaveBeenCalledOnce()
  })

  it.each([
    [
      'invoice',
      '/invoices/{id}',
      'dashboardInvoiceDetailSchema',
      { source: phase2bWireFixtures.legacyInvoiceDetail },
      projectInvoiceRequestDetail,
    ],
    [
      'credit-note',
      '/credit-notes/{id}',
      'dashboardCreditNoteDetailSchema',
      { source: phase2bWireFixtures.legacyCreditNoteDetail },
      projectCreditNoteRequestDetail,
    ],
  ] as const)(
    'rejects malformed %s detail and logs sanitized field diagnostics server-side',
    async (resource, gatewayRoute, validator, fixtures, project) => {
      const { request } = fixtures.source
      const route = `/api/dashboard/${resource}?id=${encodeURIComponent(request.requestId)}`
      const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      try {
        const matched = await invoke(route, fixtures.source)
        expect(matched.status).toBe(200)
        expect(matched.body).toEqual(project(fixtures.source))
        const malformed = await invoke(route, {
          request: { ...request, attemptCount: 'not-a-persisted-count' },
        })
        expect(malformed.status).toBe(502)
        expect(malformed.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
        expect(JSON.stringify(malformed.body)).not.toContain('validationIssues')
        expect(diagnostic).toHaveBeenCalledWith(
          'dashboard_request_detail_contract_diagnostic',
          expect.objectContaining({
            correlationId: malformed.headers['x-request-id'],
            validator,
            upstreamRoute: `/api/dashboard${gatewayRoute}`,
            issues: [{ path: 'request.attemptCount', expected: 'number', actual: 'string' }],
          }),
        )
        expect(JSON.stringify(diagnostic.mock.calls)).not.toContain('not-a-persisted-count')
      } finally {
        diagnostic.mockRestore()
      }
    },
  )

  it('keeps the unconfirmed request alias gated', async () => {
    const payload = Object.values(mockInvoiceDetails)[0]!
    const blocked = await invoke(`/api/dashboard/request?id=${payload.request.requestId}`, payload)
    expect(blocked.status).toBe(503)
    expect(blocked.body).toMatchObject({ error: { code: 'CONTRACT_ROUTE_UNAVAILABLE' } })
    expect(blocked.fetch).not.toHaveBeenCalled()
  })

  it.each([401, 403, 404, 503])(
    'distinguishes an actual upstream HTTP %s failure from a local route restriction',
    async (upstreamStatus) => {
      const result = await invoke(
        '/api/dashboard/invoices',
        { error: { code: 'GATEWAY_ROUTE_UNAVAILABLE' } },
        'GET',
        upstreamStatus,
      )
      expect(result.fetch).toHaveBeenCalledOnce()
      expect(result.status).toBe([401, 403].includes(upstreamStatus) ? 502 : upstreamStatus)
      expect(result.body).toMatchObject({
        error: {
          code: 'GATEWAY_ROUTE_UNAVAILABLE',
          upstreamStatus,
          message: [401, 403].includes(upstreamStatus)
            ? 'The middleware gateway rejected the dashboard service credential.'
            : `The middleware gateway returned HTTP ${upstreamStatus}.`,
        },
      })
    },
  )

  it.each(['health?check=live', 'health?check=ready', 'telemetry', 'writeback?id=request-123'])(
    'does not forward undocumented service-bearer read: %s',
    async (resource) => {
      const result = await invoke(`/api/dashboard/${resource}`)
      expect(result.status).toBe(503)
      expect(result.body).toMatchObject({ error: { code: 'CONTRACT_ROUTE_UNAVAILABLE' } })
      expect(result.fetch).not.toHaveBeenCalled()
    },
  )

  it.each([
    'page=',
    'page=1e2',
    'page=0x10',
    'page=%20',
    'page=1.5',
    'page=9007199254740993',
    'page=1&page=2',
    'pageSize=101',
    'status=MadeUp',
    '...path=invoices',
  ])('rejects invalid history query %s before upstream access', async (query) => {
    const result = await invoke(`/api/dashboard/invoices?${query}`)
    expect(result.status).toBe(400)
    expect(result.fetch).not.toHaveBeenCalled()
  })

  it.each([
    { page: 2, pageSize: 25, total: 0, items: [] },
    { page: 1, pageSize: 10, total: 0, items: [] },
    { page: 1, pageSize: 25, total: 0, items: [mockInvoices[0]] },
  ])('rejects inconsistent pagination envelopes', async (payload) => {
    const result = await invoke('/api/dashboard/invoices', payload)
    expect(result.status).toBe(502)
    expect(result.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
  })

  it('rejects history rows that extend past the reported total after the page offset', async () => {
    const result = await invoke('/api/dashboard/invoices?page=2&pageSize=1', {
      page: 2,
      pageSize: 1,
      total: 1,
      items: [mockInvoices[0]],
    })
    expect(result.status).toBe(502)
    expect(result.body).toMatchObject({ error: { code: 'UPSTREAM_CONTRACT_ERROR' } })
  })

  it('allows an empty history page beyond the reported total', async () => {
    const page = { page: 2, pageSize: 1, total: 1, items: [] }
    const result = await invoke('/api/dashboard/invoices?page=2&pageSize=1', page)
    expect(result.status).toBe(200)
    expect(result.body).toEqual(page)
  })

  it('rejects unsafe list evidence and secret fields', async () => {
    for (const item of [
      { ...mockInvoices[0], authorization: 'Bearer private-secret' },
      { ...mockInvoices[0], customerName: token },
      { ...mockInvoices[0], qrCode: 'javascript:alert(1)' },
    ]) {
      const result = await invoke('/api/dashboard/invoices', {
        page: 1,
        pageSize: 25,
        total: 1,
        items: [item],
      })
      expect(result.status).toBe(502)
      expect(JSON.stringify(result.body)).not.toContain(token)
      expect(JSON.stringify(result.body)).not.toContain('private-secret')
    }
  })

  it.each(['fiscalize', 'invoice-writeback', 'credit-note-writeback'])(
    'has no action mapping for %s and never sends a mutation',
    async (action) => {
      const path = `/api/dashboard/actions/${action}`
      expect((await invoke(path)).status).toBe(404)
      for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        const result = await invoke(path, {}, method)
        expect(result.status).toBe(405)
        expect(result.headers.allow).toBe('GET')
        expect(result.fetch).not.toHaveBeenCalled()
      }
    },
  )
})
