import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { handleDashboardRequest, type ApiRequest, type ApiResponse } from './dashboard-gateway'
import { phase2bWireFixtures } from '../../src/features/api/__fixtures__/phase-2b-dashboard-diagnostics'
import { middlewareLog } from '../../src/features/api/__fixtures__/operational-logs'
import { mockCreditNotes, mockInvoices } from '../../src/features/api/mock-api-fixtures'
import {
  adversarialMalformedOptionalEvidenceIncident,
  creditNoteFailureIncident,
  enrichedInvoiceFailureIncident,
  explicitNullDiagnosticEvidenceIncident,
  historicalIncidentWithoutDiagnosticEvidence,
  legacyInvoiceFailureIncident,
  laterIndependentStuckReceiptEpisode,
  malformedOptionalEvidenceIncident,
  resolvedStuckReceiptIncident,
  sensitiveIncidentSentinels,
  uncertainInvoiceIncident,
  uncertainCreditNoteIncident,
} from '../../src/features/api/__fixtures__/phase-3a-operational-incidents.dashboard'

const browserOriginName = '127.0.0.1'
const phase2fIntegrationEnabled = process.env.DASHBOARD_PHASE2F_HTTP_TEST === '1'
const ids = {
  invoice: 'synthetic-invoice-request',
  creditNote: 'synthetic-credit-note-request',
  zohoInvoice: 'synthetic-zoho-invoice',
  zohoCreditNote: 'synthetic-zoho-credit-note',
}
const sentinels = {
  snapshotName: 'MICAH-UMBER-HELIUM-opaque-snapshot-71e4',
  snapshotDescription: 'LAGOON-EMBER-QUARTZ-description-opaque-2bf7',
  snapshotHsCode: 'CINDER-MAPLE-VAULT-hs-opaque-5c9a',
  invoiceSnapshotNumber: 'OPAQUE-INVOICE-SNAPSHOT-NUMBER-9adf71',
  invoiceSnapshotDate: 'OPAQUE-INVOICE-SNAPSHOT-DATE-d91a03',
  invoiceSnapshotCurrency: 'Q7v9K2mA',
  creditSnapshotAmount: 'OPAQUE-CREDIT-SNAPSHOT-AMOUNT-76de',
  creditSnapshotLineQuantity: 'OPAQUE-CREDIT-SNAPSHOT-QUANTITY-1ae8',
  invoiceLastError: 'TUNDRA-COPPER-ORBIT-last-error-84ac',
  invoiceSummary: 'WILLOW-COMET-SAPPHIRE-summary-913d',
  invoiceObserved: 'HARBOUR-PAPER-DELTA-observed-4770',
  invoiceExplanation: 'MARBLE-ORCHID-ANCHOR-explanation-1bb3',
  invoiceGuidance: 'BANYAN-COBALT-THISTLE-guidance-60ee',
  invoiceListCode: 'BIRCH-EMBER-NEBULA-list-code-510f',
  invoiceListMessage: 'SILVER-MOSS-CANYON-list-message-741c',
  creditLastError: 'CLOUD-MEADOW-FABLE-cn-last-error-4691',
  creditErrorDetails: 'VIOLET-ANCHOR-MINT-attempt-error-9c31',
  creditErrorCategory: 'ALPINE-COPPER-BRIDGE-category-281a',
  g03Argument: 'MOSAIC-INDIGO-ASH-command-argument-35f0',
  g03Response: 'PRAIRIE-GLASS-THUNDER-device-response-0b93',
}

const requestFixtures = new Map<string, unknown>()
const documentFixtures = new Map<string, unknown>()
let activeInvoiceFixture = 'enriched-invoice'
let activeCreditNoteFixture = 'enriched-credit-note'
let activeOperationalIncidents: unknown = { page: 1, pageSize: 8, total: 0, items: [] }
let activeIncidentStatus = 200
let activeDashboardRole: 'admin' | 'operator' | 'viewer' | null = 'viewer'
let activeIncidentResponseGate: Promise<void> | null = null
let appServer: Server
let gatewayServer: Server
let appOrigin: string
let gatewayOrigin: string
interface SyntheticBrowserPage {
  waitForResponse(
    predicate: (response: SyntheticBrowserResponse) => boolean,
  ): Promise<SyntheticBrowserResponse>
  goto(url: string, options?: { waitUntil?: string }): Promise<unknown>
  addScriptTag(options: { path: string }): Promise<unknown>
  keyboard: { press(key: string): Promise<void> }
  setViewport(viewport: {
    width: number
    height: number
    isMobile?: boolean
    hasTouch?: boolean
    deviceScaleFactor?: number
  }): Promise<unknown>
  screenshot(options: { path: string; fullPage?: boolean }): Promise<unknown>
  evaluate<Result>(callback: () => Result): Promise<Result>
  evaluate<Result, Argument>(
    callback: (argument: Argument) => Result,
    argument: Argument,
  ): Promise<Result>
  on(event: 'response', callback: (response: SyntheticBrowserResponse) => void): void
  on(
    event: 'console',
    callback: (message: { type: () => string; text: () => string }) => void,
  ): void
  on(event: 'pageerror', callback: (error: { message: string }) => void): void
  waitForFunction(callback: () => unknown): Promise<unknown>
  waitForSelector(selector: string): Promise<unknown>
  createCDPSession(): Promise<{
    send(method: string): Promise<unknown>
    detach(): Promise<void>
  }>
  click(selector: string): Promise<void>
  evaluateOnNewDocument(callback: () => void): Promise<unknown>
  close(): Promise<void>
}
interface SyntheticBrowserResponse {
  url(): string
  status(): number
  buffer(): Promise<Buffer>
}
interface SyntheticBrowser {
  newPage(): Promise<SyntheticBrowserPage>
  close(): Promise<void>
}
let browser: SyntheticBrowser
const capturedUpstream: Array<{ path: string; authorization: string | undefined }> = []

function copy<T>(value: T): T {
  return structuredClone(value)
}

function json(res: ServerResponse, status: number, value: unknown) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  res.end(body)
}

function listen(server: Server): Promise<number> {
  return new Promise((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(0, browserOriginName, () => {
      server.removeListener('error', reject)
      const address = server.address()
      if (!address || typeof address === 'string') return reject(new Error('Missing loopback port'))
      resolveListen(address.port)
    })
  })
}

function createUpstreamFixtures() {
  const legacyInvoice = phase2bWireFixtures.legacyInvoiceDetail
  const enrichedInvoice = phase2bWireFixtures.invoiceRequestDiagnostic
  const privacyInvoice = copy(enrichedInvoice)
  privacyInvoice.request.lastError = {
    code: 'device_rejection_40',
    message: sentinels.invoiceLastError,
  }
  privacyInvoice.request.failureDiagnostic = {
    ...privacyInvoice.request.failureDiagnostic!,
    summary: sentinels.invoiceSummary,
    observedFailure: sentinels.invoiceObserved,
    explanation: sentinels.invoiceExplanation,
    guidance: sentinels.invoiceGuidance,
  }
  privacyInvoice.request.snapshot.invoice.invoiceNumber = sentinels.invoiceSnapshotNumber
  privacyInvoice.request.snapshot.invoice.date = sentinels.invoiceSnapshotDate
  privacyInvoice.request.snapshot.invoice.currency = sentinels.invoiceSnapshotCurrency

  const legacyCreditNote = phase2bWireFixtures.legacyCreditNoteDetail
  const enrichedCreditNote = phase2bWireFixtures.creditNoteAttemptDiagnostic
  const privacyCreditNote = copy(enrichedCreditNote)
  privacyCreditNote.request.lastError = {
    code: 'device_rejection_40',
    message: sentinels.creditLastError,
  }
  const attempt = privacyCreditNote.request.attempts[0]!
  attempt.errorDetails = sentinels.creditErrorDetails
  attempt.errorCategory = sentinels.creditErrorCategory
  const attemptEvidence = attempt.deviceEvidence as Array<Record<string, unknown>>
  attemptEvidence[0]!.errorCategory = sentinels.creditErrorCategory
  privacyCreditNote.request.snapshot.amount = sentinels.creditSnapshotAmount
  privacyCreditNote.request.snapshot.lines[0]!.quantity = sentinels.creditSnapshotLineQuantity

  requestFixtures.set('legacy-invoice', legacyInvoice)
  requestFixtures.set('enriched-invoice', enrichedInvoice)
  requestFixtures.set('privacy-invoice', privacyInvoice)
  requestFixtures.set('legacy-credit-note', legacyCreditNote)
  requestFixtures.set('enriched-credit-note', enrichedCreditNote)
  requestFixtures.set('privacy-credit-note', privacyCreditNote)

  const snapshotDocument = {
    documentType: 'invoice',
    zohoDocumentId: ids.zohoInvoice,
    document: {
      invoice_id: ids.zohoInvoice,
      invoice_number: 'INV-SYNTHETIC-HTTP-01',
      customer_name: 'Synthetic HTTP fixture customer',
      currency_code: 'KES',
      total: '116.00',
      tax_total: '16.00',
      line_items: [{ name: 'Authoritative source item', quantity: '2', rate: '50.00' }],
    },
    fiscalizationRequest: {
      requestId: ids.invoice,
      status: 'Failed',
      executionStatus: 'Failed',
      receiptConfirmed: false,
      writebackStatus: 'failed',
      snapshot: {
        capturedAt: '2026-12-18T08:00:00.000Z',
        lineItems: [
          {
            name: sentinels.snapshotName,
            description: sentinels.snapshotDescription,
            itemId: 'snapshot-line-01',
            quantity: '2',
            unitPrice: '50.00',
            taxClass: 'A',
            hsCode: sentinels.snapshotHsCode,
            hsName: 'UNRESTRICTED-SNAPSHOT-HS-NAME-SENTINEL',
            exemptionNum: 'UNRESTRICTED-SNAPSHOT-EXEMPTION-SENTINEL',
          },
        ],
      },
      commandSequence: [
        {
          command: 'SellPLUfromExtDB',
          arguments: { opaqueArgument: sentinels.g03Argument },
          response: sentinels.g03Response,
        },
      ],
      deviceValues: { kraTransmissionResult: sentinels.g03Response },
      attempts: [],
    },
  }
  documentFixtures.set('snapshot-invoice', snapshotDocument)
  documentFixtures.set('safe-credit-note', {
    documentType: 'credit_note',
    zohoDocumentId: ids.zohoCreditNote,
    document: {
      creditnote_id: ids.zohoCreditNote,
      creditnote_number: 'CN-SYNTHETIC-HTTP-01',
      customer_name: 'Synthetic HTTP fixture customer',
      currency_code: 'KES',
      total: '50.00',
    },
    fiscalizationRequest: null,
  })
  const snapshotCreditNote = {
    ...snapshotDocument,
    documentType: 'credit_note',
    zohoDocumentId: ids.zohoCreditNote,
    document: {
      creditnote_id: ids.zohoCreditNote,
      creditnote_number: 'CN-SYNTHETIC-HTTP-01',
      customer_name: 'Synthetic HTTP fixture customer',
      currency_code: 'KES',
      total: '50.00',
    },
    fiscalizationRequest: {
      ...snapshotDocument.fiscalizationRequest,
      requestId: ids.creditNote,
    },
  }
  documentFixtures.set('snapshot-credit-note', snapshotCreditNote)
}

function sourceForUpstream(pathname: string) {
  const requestId = pathname.split('/').at(-1)
  if (pathname.startsWith('/api/dashboard/invoices/')) {
    if (requestId === ids.invoice) return requestFixtures.get(activeInvoiceFixture)
  }
  if (pathname.startsWith('/api/dashboard/credit-notes/')) {
    if (requestId === ids.creditNote) return requestFixtures.get(activeCreditNoteFixture)
  }
  if (pathname === '/api/dashboard/invoices') {
    const row = {
      ...copy(mockInvoices[1]!),
      requestId: ids.invoice,
      zohoDocumentId: ids.zohoInvoice,
      documentNumber: 'INV-SYNTHETIC-LIST-01',
      lastError: { code: sentinels.invoiceListCode, message: sentinels.invoiceListMessage },
    }
    return { page: 1, pageSize: 25, total: 1, items: [row] }
  }
  if (pathname === '/api/dashboard/credit-notes') {
    return { page: 1, pageSize: 25, total: 1, items: mockCreditNotes.slice(0, 1) }
  }
  if (pathname === `/api/dashboard/documents/invoices/${ids.zohoInvoice}`)
    return documentFixtures.get('snapshot-invoice')
  if (pathname === `/api/dashboard/documents/credit-notes/${ids.zohoCreditNote}`)
    return documentFixtures.get('snapshot-credit-note')
  if (pathname === '/api/dashboard/logs') return { items: [middlewareLog], nextCursor: null }
  if (pathname === '/api/dashboard/operational-incidents') return activeOperationalIncidents
  return undefined
}

function makeDashboardRoute(path: string) {
  const incoming = new URL(path, 'http://dashboard.test')
  if (
    incoming.pathname === '/api/dashboard' &&
    incoming.searchParams.get('dashboardResource') === 'operational-incidents'
  ) {
    incoming.searchParams.delete('dashboardResource')
    return `/api/dashboard/operational-incidents${incoming.search}`
  }
  if (
    incoming.pathname === '/api/dashboard' &&
    incoming.searchParams.get('dashboardResource') === 'logs'
  ) {
    incoming.searchParams.delete('dashboardResource')
    return `/api/dashboard/logs${incoming.search}`
  }
  const documentMatch = incoming.pathname.match(
    /^\/api\/dashboard\/documents\/(invoices|credit-notes)\/([A-Za-z0-9_-]+)$/,
  )
  if (documentMatch) {
    const resource = documentMatch[1] === 'invoices' ? 'invoice' : 'credit-note'
    return `/api/dashboard/documents/${resource}?id=${encodeURIComponent(documentMatch[2]!)}`
  }
  return path
}

function apiResponseAdapter(res: ServerResponse): ApiResponse {
  let statusCode = 200
  const headers: Record<string, string | string[]> = {}
  const adapter: ApiResponse = {
    status(code) {
      statusCode = code
      return adapter
    },
    setHeader(name, value) {
      headers[name] = value
      return adapter
    },
    json(value) {
      const body = JSON.stringify(value)
      res.writeHead(statusCode, {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
      })
      res.end(body)
    },
  }
  return adapter
}

async function handleApiRequest(req: IncomingMessage, res: ServerResponse) {
  const path = makeDashboardRoute(req.url ?? '/')
  if (path === '/api/auth/session') {
    return json(res, 200, {
      user: {
        email: `synthetic-${activeDashboardRole ?? 'signed-out'}@example.test`,
        role: activeDashboardRole ?? 'viewer',
      },
      expiresAt: Date.now() + 60_000,
    })
  }
  if (!path.startsWith('/api/dashboard/')) return json(res, 404, { error: 'not found' })
  const handlerRequest: ApiRequest = {
    method: req.method,
    url: path,
    headers: { cookie: 'synthetic-session-for-test-only' },
  }
  await handleDashboardRequest(handlerRequest, apiResponseAdapter(res), {
    authorize: (_request, response) => {
      if (activeDashboardRole === null) {
        response.status(401).json({ error: { code: 'UNAUTHENTICATED' } })
        return null
      }
      return {
        email: `synthetic-${activeDashboardRole}@example.test`,
        role: activeDashboardRole,
        expiresAt: Date.now() + 60_000,
      }
    },
    env: {
      NODE_ENV: 'test',
      DASHBOARD_UPSTREAM_BASE_URL: 'https://gateway.fixture.test',
      DASHBOARD_UPSTREAM_TOKEN: 'synthetic-integration-token',
    },
    fetch: (input, init) => {
      const requested = new URL(typeof input === 'string' ? input : input.toString())
      const localTarget = new URL(`${requested.pathname}${requested.search}`, gatewayOrigin)
      return fetch(localTarget, init)
    },
  })
}

async function startServers() {
  gatewayServer = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${browserOriginName}`)
    capturedUpstream.push({
      path: `${url.pathname}${url.search}`,
      authorization: req.headers.authorization,
    })
    const body = sourceForUpstream(url.pathname)
    if (body === undefined) return json(res, 404, { code: 'SYNTHETIC_FIXTURE_NOT_FOUND' })
    if (url.pathname === '/api/dashboard/operational-incidents') {
      if (activeIncidentResponseGate) await activeIncidentResponseGate
      return json(
        res,
        activeIncidentStatus,
        activeIncidentStatus === 200 ? body : { code: 'SYNTHETIC_INCIDENT_UPSTREAM_ERROR' },
      )
    }
    return json(res, 200, body)
  })
  const upstreamPort = await listen(gatewayServer)
  gatewayOrigin = `http://${browserOriginName}:${upstreamPort}`

  const distRoot = resolve(process.cwd(), 'dist')
  appServer = createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? '/', `http://${browserOriginName}`).pathname
      if (path.startsWith('/api/')) return await handleApiRequest(req, res)
      const candidate = resolve(distRoot, `.${decodeURIComponent(path)}`)
      const safeCandidate = candidate === distRoot || candidate.startsWith(distRoot + sep)
      if (!safeCandidate) return json(res, 400, { error: 'invalid path' })
      let file = candidate
      try {
        if (!(await stat(file)).isFile()) file = join(distRoot, 'index.html')
      } catch {
        file = join(distRoot, 'index.html')
      }
      const bytes = await readFile(file)
      const contentType =
        extname(file) === '.html'
          ? 'text/html; charset=utf-8'
          : extname(file) === '.js'
            ? 'text/javascript; charset=utf-8'
            : extname(file) === '.css'
              ? 'text/css; charset=utf-8'
              : 'application/octet-stream'
      res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': bytes.byteLength })
      res.end(bytes)
    } catch {
      json(res, 500, { error: 'synthetic integration server error' })
    }
  })
  const appPort = await listen(appServer)
  appOrigin = `http://${browserOriginName}:${appPort}`
}

async function loadPuppeteer() {
  const root = process.env.HALLMARK_PUPPETEER
  if (!root) throw new Error('HALLMARK_PUPPETEER must point to the isolated verification tooling.')
  const modulePath = resolve(root, 'node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
  const loaded = (await import(pathToFileURL(modulePath).href)) as { default?: unknown }
  return (loaded.default ?? loaded) as {
    launch: (options: Record<string, unknown>) => Promise<SyntheticBrowser>
  }
}

if (phase2fIntegrationEnabled) {
  beforeAll(async () => {
    if (!(await stat(resolve(process.cwd(), 'dist/index.html')).catch(() => false))) {
      throw new Error(
        'Build the production dashboard first with `pnpm build` before this HTTP test.',
      )
    }
    createUpstreamFixtures()
    await startServers()
    const puppeteer = await loadPuppeteer()
    browser = await puppeteer.launch({
      executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium',
      headless: true,
      args: ['--disable-gpu'],
    })
  }, 30_000)

  afterAll(async () => {
    await browser?.close()
    for (const server of [appServer, gatewayServer]) {
      if (!server?.listening) continue
      await new Promise<void>((resolveClose, rejectClose) =>
        server.close((error) => (error ? rejectClose(error) : resolveClose())),
      )
    }
  }, 30_000)
}

async function browserRequest(path: string) {
  const page = await browser.newPage()
  const targetUrl = new URL(path, appOrigin)
  const targetedResponse = page.waitForResponse((response) => {
    if (!response.url().startsWith(`${appOrigin}/api/dashboard`)) return false
    const responseUrl = new URL(response.url())
    return responseUrl.pathname === targetUrl.pathname && responseUrl.search === targetUrl.search
  })
  await page.goto(appOrigin, { waitUntil: 'domcontentloaded' })
  const result = await page.evaluate(async (requestPath: string) => {
    const response = await fetch(requestPath, { credentials: 'same-origin', cache: 'no-store' })
    return { status: response.status, text: await response.text() }
  }, path)
  const response = await targetedResponse
  const capturedBytes = (await response.buffer()).toString('utf8')
  await page.close()
  if (response.status() !== result.status || capturedBytes !== result.text)
    throw new Error(
      `Chromium response bytes did not match the browser fetch result for ${targetUrl.pathname}.`,
    )
  return { ...result, capturedBytes, capturedStatus: response.status() }
}

async function visitAppRoute(path: string) {
  const page = await browser.newPage()
  const consoleMessages: Array<{ type: string; text: string }> = []
  const pageErrors: string[] = []
  const networkResponses: Array<{ url: string; status: number }> = []
  const responses: Promise<{ url: string; status: number; bytes: string }>[] = []
  page.on('console', (message) =>
    consoleMessages.push({ type: message.type(), text: message.text() }),
  )
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('response', (response) => {
    networkResponses.push({ url: response.url(), status: response.status() })
    if (response.url().includes('/api/dashboard')) {
      responses.push(
        response
          .buffer()
          .then((bytes: Buffer) => ({
            url: response.url(),
            status: response.status(),
            bytes: bytes.toString('utf8'),
          }))
          .catch(() => ({ url: response.url(), status: response.status(), bytes: '' })),
      )
    }
  })
  await page.goto(`${appOrigin}${path}`, { waitUntil: 'networkidle0' })
  await page.waitForFunction(
    () =>
      !(
        globalThis as unknown as { document: { body: { innerText: string } } }
      ).document.body.innerText.includes('Loading persisted'),
  )
  return {
    page,
    responses: await Promise.all(responses),
    consoleMessages,
    pageErrors,
    networkResponses,
  }
}

describe.skipIf(!phase2fIntegrationEnabled)('synthetic browser-to-BFF HTTP integration', () => {
  it('accepts legacy and enriched incidents over real loopback HTTP and renders safe diagnostics in Chromium', async () => {
    const path = '/api/dashboard?dashboardResource=operational-incidents&page=1&pageSize=8'
    const legacyPage = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [legacyInvoiceFailureIncident],
    }
    const enrichedPage = {
      page: 1,
      pageSize: 8,
      total: 7,
      items: [
        enrichedInvoiceFailureIncident,
        uncertainCreditNoteIncident,
        creditNoteFailureIncident,
        uncertainInvoiceIncident,
        historicalIncidentWithoutDiagnosticEvidence,
        resolvedStuckReceiptIncident,
        laterIndependentStuckReceiptEpisode,
      ],
    }
    const malformedPage = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [malformedOptionalEvidenceIncident],
    }

    activeOperationalIncidents = legacyPage
    const legacy = await browserRequest(path)
    expect(legacy.status).toBe(200)
    expect(JSON.parse(legacy.capturedBytes).items[0].id).toBe('incident-fixture-1')
    expect(JSON.parse(legacy.capturedBytes).items[0].diagnosticEvidence).toBeUndefined()

    activeOperationalIncidents = enrichedPage
    const enriched = await browserRequest(path)
    expect(enriched.status).toBe(200)
    expect(JSON.parse(enriched.capturedBytes).items[0].diagnosticEvidence.version).toBe(1)

    activeOperationalIncidents = malformedPage
    const malformed = await browserRequest(path)
    expect(malformed.status).toBe(200)
    expect(malformed.capturedBytes).not.toContain('unknownNestedPayload')
    expect(malformed.capturedBytes).not.toContain('discard')
    for (const sentinel of Object.values(sensitiveIncidentSentinels)) {
      expect(malformed.capturedBytes).not.toContain(sentinel)
    }
    expect(JSON.parse(malformed.capturedBytes).items[0]).toMatchObject({
      id: malformedOptionalEvidenceIncident.id,
      status: 'open',
    })

    const explicitNullPage = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [
        {
          ...explicitNullDiagnosticEvidenceIncident,
          stage: 'UNSAFE_STAGE_FROM_NULL_SENTINEL',
          errorCode: 'UNSAFE_CODE_FROM_NULL_SENTINEL',
          errorMessage: 'UNSAFE-OPAQUE-ERROR-FROM-NULL-SENTINEL',
        },
      ],
    }
    activeOperationalIncidents = explicitNullPage
    const explicitNull = await browserRequest(path)
    expect(explicitNull.status).toBe(200)
    expect(explicitNull.capturedBytes).not.toContain('UNSAFE_STAGE_FROM_NULL_SENTINEL')
    expect(explicitNull.capturedBytes).not.toContain('UNSAFE_CODE_FROM_NULL_SENTINEL')
    expect(explicitNull.capturedBytes).not.toContain('UNSAFE-OPAQUE-ERROR-FROM-NULL-SENTINEL')
    expect(JSON.parse(explicitNull.capturedBytes).items[0]).toMatchObject({
      id: explicitNullDiagnosticEvidenceIncident.id,
      status: explicitNullDiagnosticEvidenceIncident.status,
    })
    expect(JSON.parse(explicitNull.capturedBytes).items[0].diagnosticEvidence).toBeUndefined()
    expect(JSON.parse(explicitNull.capturedBytes).items[0].errorMessage).toContain(
      'underlying cause is not established',
    )

    const upstreamIncidentPath = makeDashboardRoute(path)
    const countIncidentRequests = () =>
      capturedUpstream.filter((request) => request.path === upstreamIncidentPath).length
    const beforeRoleRequests = countIncidentRequests()
    for (const role of ['admin', 'operator', 'viewer'] as const) {
      activeDashboardRole = role
      activeOperationalIncidents = legacyPage
      const roleResponse = await browserRequest(path)
      expect(roleResponse.status).toBe(200)
      expect(JSON.parse(roleResponse.capturedBytes).items[0].id).toBe('incident-fixture-1')
    }
    activeDashboardRole = null
    const unauthenticated = await browserRequest(path)
    expect(unauthenticated.status).toBe(401)
    expect(unauthenticated.capturedBytes).toContain('UNAUTHENTICATED')
    expect(countIncidentRequests()).toBe(beforeRoleRequests + 3)
    activeDashboardRole = 'viewer'

    for (const upstreamStatus of [400, 401, 403, 500]) {
      activeIncidentStatus = upstreamStatus
      const upstreamFailure = await browserRequest(path)
      expect(upstreamFailure.status).toBe(
        upstreamStatus === 401 || upstreamStatus === 403 ? 502 : upstreamStatus,
      )
      expect(upstreamFailure.capturedBytes).toContain('SYNTHETIC_INCIDENT_UPSTREAM_ERROR')
      expect(upstreamFailure.capturedBytes).not.toContain('synthetic-integration-token')
    }
    activeIncidentStatus = 200

    const originBeforeUnavailable = gatewayOrigin
    const unavailableServer = createServer()
    const unavailablePort = await listen(unavailableServer)
    await new Promise<void>((resolveClose, rejectClose) =>
      unavailableServer.close((error) => (error ? rejectClose(error) : resolveClose())),
    )
    gatewayOrigin = `http://${browserOriginName}:${unavailablePort}`
    const unavailableUpstream = await browserRequest(path)
    expect(unavailableUpstream.status).toBe(502)
    expect(unavailableUpstream.capturedBytes).toContain('UPSTREAM_UNAVAILABLE')
    gatewayOrigin = originBeforeUnavailable

    let releaseIncidentResponse!: () => void
    activeIncidentResponseGate = new Promise<void>((resolveGate) => {
      releaseIncidentResponse = resolveGate
    })
    const timedOut = await browserRequest(path)
    expect(timedOut.status).toBe(504)
    expect(timedOut.capturedBytes).toContain('UPSTREAM_TIMEOUT')
    releaseIncidentResponse()
    activeIncidentResponseGate = null

    activeOperationalIncidents = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [adversarialMalformedOptionalEvidenceIncident],
    }
    const adversarialMalformed = await browserRequest(path)
    expect(adversarialMalformed.status).toBe(200)
    for (const sentinel of [
      'UNSAFE-OPAQUE-HISTORIC-ERROR-SENTINEL',
      'UNSAFE_STAGE_SENTINEL',
      'UNSAFE_CODE_SENTINEL',
      'MICAH-UMBER-HELIUM-unfamiliar-credential-83fd',
    ]) {
      expect(adversarialMalformed.capturedBytes).not.toContain(sentinel)
    }

    activeOperationalIncidents = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [{ ...enrichedInvoiceFailureIncident, id: 'invalid/identity' }],
    }
    const invalidRequired = await browserRequest(path)
    expect(invalidRequired.status).toBe(502)
    expect(invalidRequired.capturedBytes).toContain('UPSTREAM_CONTRACT_ERROR')
    expect(invalidRequired.capturedBytes).not.toContain('invalid/identity')

    activeOperationalIncidents = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [
        {
          ...malformedOptionalEvidenceIncident,
          diagnosticEvidence: { unsafe: { token: 'synthetic-integration-token' } },
        },
      ],
    }
    const protectedValue = await browserRequest(path)
    expect(protectedValue.status).toBe(502)
    expect(protectedValue.capturedBytes).not.toContain('synthetic-integration-token')

    activeOperationalIncidents = enrichedPage
    const { page, consoleMessages, pageErrors, networkResponses } = await visitAppRoute('/')
    try {
      await page.waitForSelector('button[aria-label="Notifications"]')
      await page.click('button[aria-label="Notifications"]')
      await page.waitForSelector('.incident-record')
      await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: { querySelectorAll: (selector: string) => ArrayLike<{ click: () => void }> }
          }
        ).document
        for (const summary of Array.from(
          browserDocument.querySelectorAll('.incident-record summary'),
        )) {
          summary.click()
        }
      })
      await page.waitForFunction(() =>
        (
          globalThis as unknown as { document: { body: { innerText: string } } }
        ).document.body.innerText.includes('Fiscalization outcome uncertain'),
      )
      const visible = await page.evaluate(
        () =>
          (globalThis as unknown as { document: { body: { innerText: string } } }).document.body
            .innerText,
      )
      expect(visible).toContain('Evidence confidence')
      expect(visible).toContain('Cause confidence')
      expect(visible).toContain('Fiscalization outcome uncertain')
      expect(visible).toContain('issuance and non-issuance are not established')
      expect(visible).toContain('do not retry an uncertain fiscalization')
      expect(visible).toContain('Invoice INV-SYNTH-1')
      expect(visible).toContain('Credit note CN-SYNTH-1')
      expect(visible).toContain('Technical detail is unavailable')
      expect(visible).toContain('Fiscal receipt remains open')
      expect(visible).toContain('Open · Email')
      expect(visible).toContain('Resolved')
      expect(visible).not.toContain('safe to retry')
      expect(visible).not.toContain('MICAH-UMBER-HELIUM-opaque-secret-71e4')
      expect(visible).not.toContain('synthetic-oauth-refresh-token-never-real')
      await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: { querySelectorAll: (selector: string) => ArrayLike<{ focus: () => void }> }
          }
        ).document
        Array.from(browserDocument.querySelectorAll('.incident-record summary'))[1]?.focus()
      })
      await page.keyboard.press('Enter')
      let detailsOpen = await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: { querySelectorAll: (selector: string) => ArrayLike<{ open: boolean }> }
          }
        ).document
        return Array.from(browserDocument.querySelectorAll('.incident-record'))[1]?.open
      })
      expect(detailsOpen).toBe(false)
      await page.keyboard.press('Space')
      detailsOpen = await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: { querySelectorAll: (selector: string) => ArrayLike<{ open: boolean }> }
          }
        ).document
        return Array.from(browserDocument.querySelectorAll('.incident-record'))[1]?.open
      })
      expect(detailsOpen).toBe(true)
      await page.addScriptTag({
        path: '/home/mcwachira/.local/share/zohoarmco-verification/accessibility/node_modules/axe-core/axe.min.js',
      })
      const accessibility = await page.evaluate(async () => {
        const browserDocument = (
          globalThis as unknown as {
            document: { querySelector: (selector: string) => unknown }
          }
        ).document
        const axe = (
          globalThis as unknown as {
            axe: {
              run: (
                target: unknown,
                options: unknown,
              ) => Promise<{
                violations: Array<{ id: string }>
                incomplete: Array<{
                  id: string
                  nodes: Array<{
                    target: string[]
                    html: string
                    failureSummary?: string
                  }>
                }>
              }>
            }
          }
        ).axe
        const result = await axe.run(browserDocument.querySelector('.notification-popover'), {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
        return {
          violations: result.violations.map((entry) => entry.id),
          incomplete: result.incomplete.map((entry) => ({
            id: entry.id,
            nodes: entry.nodes.map(({ target, html, failureSummary }) => ({
              target,
              html,
              failureSummary,
            })),
          })),
        }
      })
      expect(accessibility.violations).toEqual([])
      expect(pageErrors).toEqual([])

      const evidenceDirectory = process.env.PHASE3B_EVIDENCE_DIR
      if (evidenceDirectory) {
        const screenshotsDirectory = join(evidenceDirectory, 'browser-incident-states')
        await mkdir(screenshotsDirectory, { recursive: true })
        const widths = [360, 390, 768, 1024, 1280, 1440, 1920, 2560]
        const responsiveChecks: Array<{
          theme: string
          width: number
          scrollWidth: number
          popoverOpen: boolean
        }> = []
        await page.setViewport({ width: 390, height: 900, isMobile: true, hasTouch: true })
        await page.evaluate(() => {
          const browserDocument = (
            globalThis as unknown as {
              document: {
                querySelector: (selector: string) => unknown
                querySelectorAll: (selector: string) => ArrayLike<{ click: () => void }>
              }
            }
          ).document
          if (!browserDocument.querySelector('.incident-history')) {
            browserDocument.querySelectorAll('button[aria-label="Notifications"]')[0]?.click()
          }
        })
        await page.waitForSelector('.incident-history button')
        const touchTargets = await page.evaluate(() => {
          const browserDocument = (
            globalThis as unknown as {
              document: {
                querySelectorAll: (selector: string) => ArrayLike<{
                  getBoundingClientRect: () => { width: number; height: number }
                }>
              }
            }
          ).document
          return Array.from(
            browserDocument.querySelectorAll('.incident-history button, .incident-actions a'),
          ).map((element) => {
            const bounds = element.getBoundingClientRect()
            return { width: bounds.width, height: bounds.height }
          })
        })
        expect(touchTargets.length).toBeGreaterThan(0)
        expect(
          touchTargets.every(({ width, height }) => width >= 44 && height >= 44),
          JSON.stringify(touchTargets),
        ).toBe(true)
        for (const theme of ['light', 'dark'] as const) {
          await page.evaluate((selectedTheme) => {
            const browserDocument = (
              globalThis as unknown as {
                document: { documentElement: { dataset: { theme?: string } } }
              }
            ).document
            browserDocument.documentElement.dataset.theme = selectedTheme
          }, theme)
          for (const width of widths) {
            await page.setViewport({
              width,
              height: 900,
              isMobile: false,
              hasTouch: false,
              deviceScaleFactor: 1,
            })
            await page.evaluate(() => {
              const browserDocument = (
                globalThis as unknown as {
                  document: {
                    querySelector: (selector: string) => unknown
                    querySelectorAll: (selector: string) => ArrayLike<{ click: () => void }>
                  }
                }
              ).document
              if (!browserDocument.querySelector('.notification-popover')) {
                browserDocument.querySelectorAll('button[aria-label="Notifications"]')[0]?.click()
              }
            })
            await page.waitForSelector('.notification-popover')
            const dimensions = await page.evaluate(() => {
              const browserDocument = (
                globalThis as unknown as {
                  document: {
                    documentElement: { clientWidth: number; scrollWidth: number }
                    body: { scrollWidth: number }
                    querySelector: (selector: string) => unknown
                  }
                }
              ).document
              return {
                viewport: browserDocument.documentElement.clientWidth,
                scrollWidth: Math.max(
                  browserDocument.documentElement.scrollWidth,
                  browserDocument.body.scrollWidth,
                ),
                popoverOpen: browserDocument.querySelector('.notification-popover') !== null,
              }
            })
            expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewport + 1)
            expect(dimensions.popoverOpen).toBe(true)
            responsiveChecks.push({
              theme,
              width,
              scrollWidth: dimensions.scrollWidth,
              popoverOpen: dimensions.popoverOpen,
            })
            await page.screenshot({
              path: join(screenshotsDirectory, `incidents-${theme}-${width}.png`),
              fullPage: true,
            })
          }
        }
        const consoleErrors = consoleMessages.filter(({ type }) => type === 'error')
        const expectedNotFoundResponses = networkResponses.filter(({ status }) => status === 404)
        const incidentRequests = networkResponses.filter(({ url }) =>
          url.includes('dashboardResource=operational-incidents'),
        )
        expect(pageErrors).toEqual([])
        expect(incidentRequests.every(({ status }) => status === 200)).toBe(true)
        expect(consoleErrors).toHaveLength(expectedNotFoundResponses.length)
        expect(
          consoleErrors.every((message) =>
            message.text.includes('server responded with a status of 404'),
          ),
        ).toBe(true)
        await writeFile(
          join(evidenceDirectory, 'browser-incident-results.json'),
          JSON.stringify(
            {
              axeViolations: accessibility.violations,
              axeIncomplete: accessibility.incomplete,
              pageErrorCount: pageErrors.length,
              consoleErrors: consoleErrors.map(({ text }) => text),
              expectedNotFoundResponses: expectedNotFoundResponses.map(({ url }) => url),
              incidentRequestStatuses: incidentRequests.map(({ status }) => status),
              touchTargets,
              responsiveChecks,
              httpStatuses: [
                legacy.status,
                enriched.status,
                malformed.status,
                invalidRequired.status,
              ],
            },
            null,
            2,
          ),
        )
      }
      await page.keyboard.press('Escape')
      await page.waitForFunction(
        () =>
          (
            globalThis as unknown as {
              document: { activeElement: { getAttribute: (name: string) => string | null } | null }
            }
          ).document.activeElement?.getAttribute('aria-label') === 'Notifications',
      )
    } finally {
      await page.close()
    }
    activeOperationalIncidents = { page: 1, pageSize: 8, total: 0, items: [] }
  }, 90_000)

  it('keeps extreme incident text contained, exposes it in the accessibility tree and does not refetch on focus', async () => {
    const longId = `L${'9'.repeat(127)}`
    const longRequestId = `R${'8'.repeat(127)}`
    const longNumber = `N${'7'.repeat(127)}`
    const longText = 'approved bounded diagnostic text '.repeat(15).slice(0, 500)
    const longIncident = {
      ...enrichedInvoiceFailureIncident,
      id: longId,
      document: {
        ...enrichedInvoiceFailureIncident.document,
        number: longNumber,
        requestId: longRequestId,
      },
      delivery: { status: 'failed', error: longText },
      errorMessage: longText,
      diagnosticEvidence: {
        ...enrichedInvoiceFailureIncident.diagnosticEvidence,
        requestId: longRequestId,
        attemptId: `A${'6'.repeat(127)}`,
        explanation: 'explanation-'.repeat(25),
        guidance: 'guidance-'.repeat(30),
      },
    }
    activeOperationalIncidents = {
      page: 1,
      pageSize: 8,
      total: 1,
      items: [longIncident],
    }
    activeIncidentStatus = 200
    activeDashboardRole = 'viewer'
    const { page, pageErrors } = await visitAppRoute('/')
    try {
      await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true })
      await page.click('button[aria-label="Notifications"]')
      await page.waitForSelector('.incident-record')
      await page.click('.incident-record summary')
      const requestCountBeforeFocus = capturedUpstream.filter(({ path }) =>
        path.startsWith('/api/dashboard/operational-incidents'),
      ).length
      const layout = await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: {
              documentElement: { clientWidth: number; scrollWidth: number }
              body: { scrollWidth: number; innerText: string }
              querySelector: (selector: string) => {
                clientWidth: number
                scrollWidth: number
                getBoundingClientRect: () => { left: number; right: number; width: number }
              } | null
            }
          }
        ).document
        const record = browserDocument.querySelector('.incident-record')
        if (!record) return null
        const bounds = record.getBoundingClientRect()
        return {
          viewportWidth: browserDocument.documentElement.clientWidth,
          pageScrollWidth: Math.max(
            browserDocument.documentElement.scrollWidth,
            browserDocument.body.scrollWidth,
          ),
          recordClientWidth: record.clientWidth,
          recordScrollWidth: record.scrollWidth,
          recordLeft: bounds.left,
          recordRight: bounds.right,
          text: browserDocument.body.innerText,
        }
      })
      expect(layout).not.toBeNull()
      expect(layout!.pageScrollWidth).toBeLessThanOrEqual(layout!.viewportWidth + 1)
      expect(layout!.recordScrollWidth).toBeLessThanOrEqual(layout!.recordClientWidth + 1)
      expect(layout!.recordLeft).toBeGreaterThanOrEqual(0)
      expect(layout!.recordRight).toBeLessThanOrEqual(layout!.viewportWidth + 1)
      expect(layout!.text).toContain(longRequestId)
      expect(layout!.text).toContain(longNumber)
      expect(layout!.text).toContain('approved bounded diagnostic text')

      const axSession = await page.createCDPSession()
      const accessibilityTree = await axSession.send('Accessibility.getFullAXTree')
      const accessibilityText = JSON.stringify(accessibilityTree)
      expect(accessibilityText).toContain('Operational notifications')
      expect(accessibilityText).toContain('Evidence confidence')
      expect(accessibilityText).toContain(longRequestId)
      const evidenceDirectory = process.env.PHASE3C2_EVIDENCE_DIR
      if (evidenceDirectory) {
        await mkdir(evidenceDirectory, { recursive: true })
        await writeFile(
          join(evidenceDirectory, 'chromium-accessibility-tree.json'),
          accessibilityText,
        )
        await page.screenshot({
          path: join(evidenceDirectory, 'long-incident-mobile-360.png'),
          fullPage: true,
        })
      }
      await axSession.detach()

      await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: { querySelector: (selector: string) => { focus: () => void } | null }
          }
        ).document
        browserDocument.querySelector('button[aria-label="Notifications"]')?.focus()
      })
      await page.keyboard.press('Tab')
      const focusEvidence = await page.evaluate(() => {
        const browserDocument = (
          globalThis as unknown as {
            document: {
              activeElement: {
                matches: (selector: string) => boolean
                getBoundingClientRect: () => {
                  left: number
                  right: number
                  top: number
                  bottom: number
                }
              } | null
              documentElement: { clientWidth: number; clientHeight: number }
            }
          }
        ).document
        const active = browserDocument.activeElement
        if (!active) return null
        const styles = (
          globalThis as unknown as {
            getComputedStyle: (element: object) => {
              outlineStyle: string
              outlineWidth: string
              boxShadow: string
            }
          }
        ).getComputedStyle(active)
        const bounds = active.getBoundingClientRect()
        return {
          focusVisible: active.matches(':focus-visible'),
          outlineStyle: styles.outlineStyle,
          outlineWidth: styles.outlineWidth,
          boxShadow: styles.boxShadow,
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
          bottom: bounds.bottom,
          viewportWidth: browserDocument.documentElement.clientWidth,
          viewportHeight: browserDocument.documentElement.clientHeight,
        }
      })
      expect(focusEvidence).not.toBeNull()
      expect(focusEvidence!.focusVisible).toBe(true)
      expect(focusEvidence!.right).toBeLessThanOrEqual(focusEvidence!.viewportWidth + 1)
      expect(focusEvidence!.bottom).toBeLessThanOrEqual(focusEvidence!.viewportHeight + 1)

      await page.evaluate(() => {
        const browserWindow = (
          globalThis as unknown as {
            window: {
              Event: new (type: string) => unknown
              dispatchEvent: (event: unknown) => void
            }
          }
        ).window
        browserWindow.dispatchEvent(new browserWindow.Event('focus'))
      })
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 100))
      const requestCountAfterFocus = capturedUpstream.filter(({ path }) =>
        path.startsWith('/api/dashboard/operational-incidents'),
      ).length
      expect(requestCountAfterFocus).toBe(requestCountBeforeFocus)
      expect(pageErrors).toEqual([])
      if (evidenceDirectory) {
        await writeFile(
          join(evidenceDirectory, 'long-incident-browser-results.json'),
          JSON.stringify(
            { layout, focusEvidence, requestCountBeforeFocus, requestCountAfterFocus },
            null,
            2,
          ),
        )
      }
    } finally {
      await page.close()
      activeOperationalIncidents = { page: 1, pageSize: 8, total: 0, items: [] }
    }
  }, 30_000)

  it('shows actual-browser pending, successful and failed initial incident loads', async () => {
    const results: Array<{ outcome: 'success' | 'failure'; responseStatus: number }> = []
    for (const outcome of ['success', 'failure'] as const) {
      let release!: () => void
      activeIncidentResponseGate = new Promise<void>((resolveGate) => {
        release = resolveGate
      })
      activeIncidentStatus = outcome === 'success' ? 200 : 500
      activeOperationalIncidents = {
        page: 1,
        pageSize: 8,
        total: 1,
        items: [legacyInvoiceFailureIncident],
      }
      const { page, pageErrors, networkResponses } = await visitAppRoute('/')
      try {
        await page.click('button[aria-label="Notifications"]')
        await page.waitForSelector('.incident-history [role="status"]')
        const pendingState = await page.evaluate(() => {
          const browserDocument = (
            globalThis as unknown as {
              document: {
                querySelector: (selector: string) => {
                  querySelector: (innerSelector: string) => { textContent: string | null } | null
                  textContent: string | null
                } | null
              }
            }
          ).document
          const history = browserDocument.querySelector('.incident-history')
          return {
            status: history?.querySelector('[role="status"]')?.textContent ?? '',
            empty: history?.textContent?.includes('No incidents recorded') ?? false,
            error: history?.querySelector('[role="alert"]') !== null,
          }
        })
        expect(pendingState.status).toContain('Loading operational incidents')
        expect(pendingState.empty).toBe(false)
        expect(pendingState.error).toBe(false)

        const evidenceDirectory = process.env.PHASE3C2_EVIDENCE_DIR
        if (evidenceDirectory) {
          await mkdir(evidenceDirectory, { recursive: true })
          await page.screenshot({
            path: join(evidenceDirectory, `incident-initial-loading-${outcome}.png`),
            fullPage: true,
          })
        }

        release()
        activeIncidentResponseGate = null
        if (outcome === 'success') await page.waitForSelector('.incident-record')
        else await page.waitForSelector('.incident-history [role="alert"]')
        const incidentResponse = networkResponses.find(({ url }) =>
          url.includes('dashboardResource=operational-incidents'),
        )
        expect(incidentResponse?.status).toBe(outcome === 'success' ? 200 : 500)
        expect(pageErrors).toEqual([])
        results.push({ outcome, responseStatus: incidentResponse!.status })
      } finally {
        release()
        activeIncidentResponseGate = null
        activeIncidentStatus = 200
        await page.close()
      }
    }
    const evidenceDirectory = process.env.PHASE3C2_EVIDENCE_DIR
    if (evidenceDirectory) {
      await mkdir(evidenceDirectory, { recursive: true })
      await writeFile(
        join(evidenceDirectory, 'incident-initial-loading-results.json'),
        JSON.stringify(results, null, 2),
      )
    }
    expect(results).toEqual([
      { outcome: 'success', responseStatus: 200 },
      { outcome: 'failure', responseStatus: 500 },
    ])
  }, 30_000)

  it('accepts untouched legacy and enriched invoice/credit-note fixtures over real HTTP and browser parsing', async () => {
    const cases = [
      [`/api/dashboard/invoice?id=${ids.invoice}`, 'legacy-invoice'],
      [`/api/dashboard/credit-note?id=${ids.creditNote}`, 'legacy-credit-note'],
      [`/api/dashboard/invoice?id=${ids.invoice}`, 'enriched-invoice'],
      [`/api/dashboard/credit-note?id=${ids.creditNote}`, 'enriched-credit-note'],
    ] as const
    for (const [path, fixtureName] of cases) {
      if (fixtureName.includes('invoice')) activeInvoiceFixture = fixtureName
      else activeCreditNoteFixture = fixtureName
      const fixture = requestFixtures.get(fixtureName) as { request: { requestId: string } }
      expect(fixture.request.requestId).toBe(
        fixtureName.includes('invoice') ? ids.invoice : ids.creditNote,
      )
      const { status, text } = await browserRequest(path)
      expect(status).toBe(200)
      expect(JSON.parse(text).request.requestId).toBe(fixture.request.requestId)
      const isCreditNote = fixtureName.includes('credit-note')
      const route = isCreditNote
        ? `/requests?kind=credit_note&id=${ids.creditNote}`
        : `/requests?id=${ids.invoice}`
      const { page, responses } = await visitAppRoute(route)
      try {
        await page.waitForSelector('[role="dialog"]')
        await page.waitForFunction(() =>
          (
            globalThis as unknown as { document: { body: { innerText: string } } }
          ).document.body.innerText.includes('Processing diagnostics'),
        )
        expect(
          responses.some(
            (response) =>
              response.status === 200 &&
              response.url.includes(
                isCreditNote ? '/api/dashboard/credit-note?' : '/api/dashboard/invoice?',
              ),
          ),
        ).toBe(true)
      } finally {
        await page.close()
      }
    }
    activeInvoiceFixture = 'privacy-invoice'
    activeCreditNoteFixture = 'privacy-credit-note'
    for (const path of [
      `/api/dashboard/invoice?id=${ids.invoice}`,
      `/api/dashboard/credit-note?id=${ids.creditNote}`,
    ]) {
      const { status, text } = await browserRequest(path)
      expect(status).toBe(200)
      expect(JSON.parse(text)).toHaveProperty('request.requestId')
    }
    expect(
      capturedUpstream.some(
        (entry) => entry.authorization === 'Bearer synthetic-integration-token',
      ),
    ).toBe(true)
  }, 30_000)

  it('keeps snapshot, invoice diagnostics and G03 sentinel values out of actual HTTP response bytes', async () => {
    const sentinelsInSnapshot = [
      sentinels.snapshotName,
      sentinels.snapshotDescription,
      sentinels.snapshotHsCode,
      'UNRESTRICTED-SNAPSHOT-HS-NAME-SENTINEL',
      'UNRESTRICTED-SNAPSHOT-EXEMPTION-SENTINEL',
      sentinels.g03Argument,
      sentinels.g03Response,
    ]
    for (const [path, expectedTotal] of [
      [`/api/dashboard/documents/invoices/${ids.zohoInvoice}`, '116.00'],
      [`/api/dashboard/documents/credit-notes/${ids.zohoCreditNote}`, '50.00'],
    ] as const) {
      const { status, text } = await browserRequest(path)
      expect(status).toBe(200)
      for (const sentinel of sentinelsInSnapshot) expect(text).not.toContain(sentinel)
      const parsed = JSON.parse(text)
      expect(parsed.document.total).toBe(expectedTotal)
      expect(parsed.fiscalizationRequest.snapshot.capturedAt).toBe('2026-12-18T08:00:00.000Z')
      expect(parsed.fiscalizationRequest.snapshot.lineItems[0]).toMatchObject({
        quantity: '2',
        unitPrice: '50.00',
      })
      expect(parsed.fiscalizationRequest.snapshot.lineItems[0]).not.toHaveProperty('itemId')
      expect(parsed.fiscalizationRequest.commandSequence).toEqual([{ command: 'SellPLUfromExtDB' }])
    }
    const { text } = await browserRequest(`/api/dashboard/documents/invoices/${ids.zohoInvoice}`)
    const parsed = JSON.parse(text)
    expect(parsed.document.invoice_number).toBe('INV-SYNTHETIC-HTTP-01')
    expect(parsed.document.tax_total).toBe('16.00')
  }, 30_000)

  it('keeps invoice and credit-note untrusted error prose out of actual HTTP response bytes', async () => {
    activeInvoiceFixture = 'privacy-invoice'
    activeCreditNoteFixture = 'privacy-credit-note'
    const invoice = await browserRequest('/api/dashboard/invoice?id=synthetic-invoice-request')
    expect(invoice.status).toBe(200)
    for (const sentinel of [
      sentinels.invoiceLastError,
      sentinels.invoiceSummary,
      sentinels.invoiceObserved,
      sentinels.invoiceExplanation,
      sentinels.invoiceGuidance,
      sentinels.invoiceSnapshotNumber,
      sentinels.invoiceSnapshotDate,
      sentinels.invoiceSnapshotCurrency,
    ])
      expect(invoice.text).not.toContain(sentinel)
    const invoiceBody = JSON.parse(invoice.text)
    expect(invoiceBody.request.requestId).toBe(ids.invoice)
    expect(invoiceBody.request.fiscalizationStatus).toBe('Failed')

    const credit = await browserRequest(
      '/api/dashboard/credit-note?id=synthetic-credit-note-request',
    )
    expect(credit.status).toBe(200)
    for (const sentinel of [
      sentinels.creditLastError,
      sentinels.creditErrorDetails,
      sentinels.creditErrorCategory,
      sentinels.creditSnapshotAmount,
      sentinels.creditSnapshotLineQuantity,
    ])
      expect(credit.text).not.toContain(sentinel)
    const creditBody = JSON.parse(credit.text)
    expect(creditBody.request.requestId).toBe(ids.creditNote)
    expect(creditBody.request.attempts[0].attemptNumber).toBe(1)
  }, 30_000)

  it('captures a real operational-log HTTP response and preserves the filtered log response contract', async () => {
    const query = new URLSearchParams({
      dashboardResource: 'logs',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-01T23:59:59.999Z',
      limit: '25',
    })
    const { status, text } = await browserRequest(`/api/dashboard?${query}`)
    expect(status).toBe(200)
    const parsed = JSON.parse(text)
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0].service).toBe('middleware')
    expect(parsed.items[0].level).toBe('error')
  }, 30_000)

  it('projects request-list error text before HTTP serialization and excludes it from the actual CSV export', async () => {
    const list = await browserRequest('/api/dashboard/invoices?page=1&pageSize=25')
    expect(list.status).toBe(200)
    expect(list.capturedBytes).toBe(list.text)
    expect(list.text).not.toContain(sentinels.invoiceListCode)
    expect(list.text).not.toContain(sentinels.invoiceListMessage)
    const parsed = JSON.parse(list.text)
    expect(parsed.items[0].requestId).toBe(ids.invoice)
    expect(parsed.items[0].documentNumber).toBe('INV-SYNTHETIC-LIST-01')

    const page = await browser.newPage()
    await page.evaluateOnNewDocument(() => {
      const urlApi = globalThis as unknown as {
        URL: {
          createObjectURL: (blob: { text: () => Promise<string> }) => string
        }
        __phase2fCsv?: string
      }
      const createObjectURL = urlApi.URL.createObjectURL.bind(urlApi.URL)
      urlApi.URL.createObjectURL = (blob) => {
        void blob.text().then((text) => {
          urlApi.__phase2fCsv = text
        })
        return createObjectURL(blob)
      }
    })
    await page.goto(`${appOrigin}/fiscalization`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.api-export:not([disabled])')
    await page.click('.api-export')
    await page.waitForFunction(() =>
      Boolean((globalThis as unknown as { __phase2fCsv?: string }).__phase2fCsv),
    )
    const csv = await page.evaluate(
      () => (globalThis as unknown as { __phase2fCsv?: string }).__phase2fCsv ?? '',
    )
    expect(csv).toContain('INV-SYNTHETIC-LIST-01')
    expect(csv).not.toContain(sentinels.invoiceListCode)
    expect(csv).not.toContain(sentinels.invoiceListMessage)
    await page.close()
  }, 30_000)

  it('renders the safe invoice evidence through the actual production React route and captures its HTTP bytes', async () => {
    const { page, responses } = await visitAppRoute(`/invoices?id=${ids.zohoInvoice}`)
    try {
      await page.waitForFunction(() =>
        (
          globalThis as unknown as { document: { body: { innerText: string } } }
        ).document.body.innerText.includes('INV-SYNTHETIC-HTTP-01'),
      )
      const bodyText = await page.evaluate(
        () =>
          (globalThis as unknown as { document: { body: { innerText: string } } }).document.body
            .innerText,
      )
      for (const sentinel of [
        sentinels.snapshotName,
        sentinels.snapshotDescription,
        sentinels.g03Response,
      ])
        expect(bodyText).not.toContain(sentinel)
      expect(
        responses.some((response) => response.url.includes('/api/dashboard/documents/invoices/')),
      ).toBe(true)
      expect(
        responses
          .filter((response) => response.url.includes('/api/dashboard/documents/invoices/'))
          .every((response) => !response.bytes.includes(sentinels.snapshotName)),
      ).toBe(true)
      expect(bodyText).toContain('INV-SYNTHETIC-HTTP-01')
      expect(bodyText).toContain('116.00')
    } finally {
      await page.close()
    }
  }, 30_000)

  it('renders the safe credit-note snapshot through its actual production React route', async () => {
    const { page, responses } = await visitAppRoute(`/credit-notes?id=${ids.zohoCreditNote}`)
    try {
      await page.waitForFunction(() =>
        (
          globalThis as unknown as { document: { body: { innerText: string } } }
        ).document.body.innerText.includes('CN-SYNTHETIC-HTTP-01'),
      )
      const bodyText = await page.evaluate(
        () =>
          (globalThis as unknown as { document: { body: { innerText: string } } }).document.body
            .innerText,
      )
      for (const sentinel of [
        sentinels.snapshotName,
        sentinels.snapshotDescription,
        sentinels.g03Response,
      ])
        expect(bodyText).not.toContain(sentinel)
      expect(bodyText).toContain('CN-SYNTHETIC-HTTP-01')
      expect(
        responses.some((response) =>
          response.url.includes('/api/dashboard/documents/credit-notes/'),
        ),
      ).toBe(true)
      expect(
        responses
          .filter((response) => response.url.includes('/api/dashboard/documents/credit-notes/'))
          .every((response) => !response.bytes.includes(sentinels.snapshotName)),
      ).toBe(true)
    } finally {
      await page.close()
    }
  }, 30_000)

  it('renders the structured invoice failure without raw diagnostics in the actual request drawer', async () => {
    activeInvoiceFixture = 'privacy-invoice'
    const { page, responses } = await visitAppRoute(`/requests?id=${ids.invoice}`)
    try {
      await page.waitForSelector('[role="dialog"]')
      const bodyText = await page.evaluate(
        () =>
          (
            globalThis as unknown as {
              document: { querySelector: (selector: string) => { innerText: string } }
            }
          ).document.querySelector('[role="dialog"]')?.innerText ?? '',
      )
      for (const sentinel of [
        sentinels.invoiceLastError,
        sentinels.invoiceSummary,
        sentinels.invoiceObserved,
        sentinels.invoiceExplanation,
        sentinels.invoiceGuidance,
      ])
        expect(bodyText).not.toContain(sentinel)
      expect(bodyText).toContain(ids.invoice)
      expect(responses.some((response) => response.url.includes('/api/dashboard/invoice?'))).toBe(
        true,
      )
      expect(
        responses
          .filter((response) => response.url.includes('/api/dashboard/invoice?'))
          .every((response) => !response.bytes.includes(sentinels.invoiceLastError)),
      ).toBe(true)
    } finally {
      await page.close()
    }
  }, 30_000)
})
