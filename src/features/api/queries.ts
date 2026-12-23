import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiMode, getJson } from '@/lib/api/client'
import { apiQueryKeys } from './queryKeys'
import { dashboardLogsPageSchema, type DashboardLogsQuery } from './log-contracts'
import {
  fiscalizationQueuePageSchema,
  fiscalizationQueueQuerySchema,
} from './fiscalization-queue-contract'
import { serializeOverviewRange } from './overview-dates'
import { refreshIntervalMs } from '@/lib/config'
import { documentDetailPath, documentDetailSchema, type DocumentKind } from './document-contracts'
import {
  dashboardCapabilitiesSchema,
  dashboardCreditNoteQueryParamsSchema,
  dashboardCreditNotePageBrowserSchema,
  dashboardCreditNoteDetailBrowserSchema,
  dashboardDeviceDiagnosticsSchema,
  dashboardServiceHealthSchema,
  dashboardInvoiceQueryParamsSchema,
  dashboardInvoicePageBrowserSchema,
  dashboardInvoiceDetailBrowserSchema,
  dashboardManualReviewQueryParamsSchema,
  dashboardManualReviewSchema,
  manualReviewCaseResponseSchema,
  dashboardOverviewSchema,
  dashboardReconciliationSchema,
  dashboardWritebacksUnavailableSchema,
} from './schemas'
import type {
  DashboardCreditNoteDetail,
  DashboardCreditNoteState,
  DashboardInvoiceDetail,
  DashboardInvoiceReconciliationStatus,
  DashboardInvoiceStatus,
  DashboardInvoiceTransmissionStatus,
  DashboardInvoiceWritebackFilter,
} from './schemas'
import type { ZodType } from 'zod'

export interface DashboardPageParams {
  page?: number
  pageSize?: number
  search?: string
  createdFrom?: string
  createdTo?: string
}

export interface DashboardInvoiceParams extends DashboardPageParams {
  status?: DashboardInvoiceStatus
  transmissionStatus?: DashboardInvoiceTransmissionStatus
  reconciliationStatus?: DashboardInvoiceReconciliationStatus
  writebackStatus?: DashboardInvoiceWritebackFilter
}

export interface DashboardCreditNoteParams extends DashboardPageParams {
  state?: DashboardCreditNoteState
  reconciliationState?: string
  writebackState?: string
}

export interface DashboardOverviewParams {
  createdFrom: string
  createdTo: string
}

export interface DashboardManualReviewParams {
  page?: number
  pageSize?: number
  status?: 'open' | 'resolved'
}

export interface FiscalizationQueueParams {
  page?: number
  pageSize?: number
}

const polling = {
  staleTime: Math.min(20_000, refreshIntervalMs),
  refetchInterval: refreshIntervalMs,
  retry: 1,
} as const

const localMockApiEnabled = import.meta.env.DEV && import.meta.env.VITE_DATA_MODE === 'mock'

function queryOptions(enabled = true, allowLocalMock = false) {
  return {
    ...polling,
    enabled: (apiMode === 'api' || (allowLocalMock && localMockApiEnabled)) && enabled,
  } as const
}

function getDashboardJson<T>(path: string, schema: ZodType<T>, signal?: AbortSignal) {
  if (localMockApiEnabled) {
    return import('./mock-api-adapter').then(({ getMockDashboardJson }) =>
      getMockDashboardJson(path, schema, signal),
    )
  }
  return getJson(path, schema, signal)
}

export function toQueryString(params: object) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const value = search.toString()
  return value ? `?${value}` : ''
}

function omitEmptyQueryValues<T extends object>(params: T) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  )
}

export function buildDashboardInvoiceListPath(params: DashboardInvoiceParams) {
  const normalized = omitEmptyQueryValues(params)
  return `/api/dashboard/invoices${toQueryString(dashboardInvoiceQueryParamsSchema.parse(normalized))}`
}

export function buildDashboardCreditNoteListPath(params: DashboardCreditNoteParams) {
  const normalized = omitEmptyQueryValues(params)
  return `/api/dashboard/credit-notes${toQueryString(dashboardCreditNoteQueryParamsSchema.parse(normalized))}`
}

export function buildDashboardOverviewPath(params: DashboardOverviewParams) {
  return `/api/dashboard/overview${toQueryString(serializeOverviewRange(params))}`
}

export function buildDashboardManualReviewPath(params: DashboardManualReviewParams) {
  const normalized = omitEmptyQueryValues(params)
  return `/api/dashboard/manual-review${toQueryString(dashboardManualReviewQueryParamsSchema.parse(normalized))}`
}

function withFreshness<T extends { dataUpdatedAt: number; isFetching: boolean; data: unknown }>(
  query: T,
) {
  return {
    ...query,
    lastUpdatedAt: query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt) : null,
    isRefreshing: query.isFetching && query.data !== undefined,
  }
}

function useDashboardRead<T>(
  queryKey: readonly unknown[],
  path: string | (() => string),
  schema: ZodType<T>,
  enabled = true,
  pollingEnabled = true,
) {
  return withFreshness(
    useQuery({
      queryKey,
      queryFn: ({ signal }) =>
        getDashboardJson(typeof path === 'function' ? path() : path, schema, signal),
      ...(pollingEnabled
        ? queryOptions(enabled, true)
        : {
            enabled: (apiMode === 'api' || localMockApiEnabled) && enabled,
            staleTime: Math.min(60_000, refreshIntervalMs),
            refetchInterval: false,
            retry: false,
            refetchOnWindowFocus: false,
          }),
    }),
  )
}

export function useDeviceHealthQuery() {
  return useQuery({
    queryKey: apiQueryKeys.device(),
    queryFn: ({ signal }) =>
      getDashboardJson('/api/dashboard/device', dashboardDeviceDiagnosticsSchema, signal),
    ...queryOptions(),
  })
}

/** Read-only invoices from the authenticated dashboard API namespace. */
export function useDashboardInvoiceListQuery(params: DashboardInvoiceParams = {}, enabled = true) {
  const query = { ...params, page: params.page ?? 1, pageSize: params.pageSize ?? 25 }
  const result = useQuery({
    queryKey: apiQueryKeys.dashboardInvoices(query),
    queryFn: ({ signal }) =>
      getDashboardJson(
        buildDashboardInvoiceListPath(query),
        dashboardInvoicePageBrowserSchema,
        signal,
      ),
    ...queryOptions(enabled, true),
  })
  return withFreshness(result)
}

/** Read-only credit-note requests from the authenticated dashboard API namespace. */
export function useDashboardCreditNoteListQuery(
  params: DashboardCreditNoteParams = {},
  enabled = true,
) {
  const query = { ...params, page: params.page ?? 1, pageSize: params.pageSize ?? 25 }
  const result = useQuery({
    queryKey: apiQueryKeys.dashboardCreditNotes(query),
    queryFn: ({ signal }) =>
      getDashboardJson(
        buildDashboardCreditNoteListPath(query),
        dashboardCreditNotePageBrowserSchema,
        signal,
      ),
    ...queryOptions(enabled, true),
  })
  return withFreshness(result)
}

export function useDashboardInvoiceDetailQuery(requestId: string, pollingEnabled = true) {
  return useDashboardRead(
    apiQueryKeys.dashboardInvoice(requestId),
    `/api/dashboard/invoice${toQueryString({ id: requestId })}`,
    dashboardInvoiceDetailBrowserSchema,
    Boolean(requestId),
    pollingEnabled,
  )
}

/** Read the original Zoho document using its Zoho ID, separately from request history. */
export function useDashboardDocumentDetailQuery(
  kind: DocumentKind,
  zohoDocumentId: string,
  enabled = true,
) {
  return withFreshness(
    useQuery({
      queryKey: apiQueryKeys.dashboardDocumentDetail(kind, zohoDocumentId),
      queryFn: async ({ signal }) => {
        const data = await getDashboardJson(
          documentDetailPath(kind, zohoDocumentId),
          documentDetailSchema,
          signal,
        )
        const sourceId = kind === 'invoice' ? data.document.invoice_id : data.document.creditnote_id
        if (
          data.documentType !== kind ||
          data.zohoDocumentId !== zohoDocumentId ||
          (sourceId != null && sourceId !== zohoDocumentId)
        )
          throw new Error('The returned document identity does not match the selected request.')
        return data
      },
      ...queryOptions(enabled && Boolean(zohoDocumentId), true),
    }),
  )
}

export function useDashboardCreditNoteDetailQuery(requestId: string, pollingEnabled = true) {
  return useDashboardRead(
    apiQueryKeys.dashboardCreditNote(requestId),
    `/api/dashboard/credit-note${toQueryString({ id: requestId })}`,
    dashboardCreditNoteDetailBrowserSchema,
    Boolean(requestId),
    pollingEnabled,
  )
}

export type DashboardFiscalizationRequestSupplement =
  | { status: 'not-associated'; request: null; error: null }
  | { status: 'loading'; request: null; error: null }
  | {
      status: 'available'
      request: DashboardInvoiceDetail['request'] | DashboardCreditNoteDetail['request']
      error: null
    }
  | { status: 'unavailable' | 'identity-mismatch'; request: null; error: Error }

/**
 * Optionally supplement document detail with the already-authorized fiscalization
 * request detail. Identity is checked against the source document before evidence
 * is returned. The request uses the shared cache key and does not poll.
 */
export function useDashboardFiscalizationRequestSupplement({
  documentType,
  zohoDocumentId,
  requestId,
}: {
  documentType: DocumentKind
  zohoDocumentId: string
  requestId: string | null | undefined
}): DashboardFiscalizationRequestSupplement {
  const invoice = useDashboardInvoiceDetailQuery(
    documentType === 'invoice' ? (requestId ?? '') : '',
    false,
  )
  const creditNote = useDashboardCreditNoteDetailQuery(
    documentType === 'credit_note' ? (requestId ?? '') : '',
    false,
  )

  if (!requestId) return { status: 'not-associated', request: null, error: null }
  const query = documentType === 'invoice' ? invoice : creditNote
  if (query.isError) {
    return {
      status: 'unavailable',
      request: null,
      error: query.error instanceof Error ? query.error : new Error('Request detail unavailable.'),
    }
  }
  if (!query.data) return { status: 'loading', request: null, error: null }

  const request = query.data.request
  if (
    request.requestId !== requestId ||
    request.documentType !== documentType ||
    request.zohoDocumentId !== zohoDocumentId
  ) {
    return {
      status: 'identity-mismatch',
      request: null,
      error: new Error('Fiscalization request identity does not match the selected document.'),
    }
  }
  return { status: 'available', request, error: null }
}

export function useDashboardOverviewQuery(params: DashboardOverviewParams, enabled = true) {
  return useDashboardRead(
    apiQueryKeys.dashboardOverview(params),
    () => buildDashboardOverviewPath(params),
    dashboardOverviewSchema,
    enabled && Boolean(params.createdFrom && params.createdTo),
  )
}

export function useFiscalizationQueueQuery(params: FiscalizationQueueParams = {}) {
  const query = fiscalizationQueueQuerySchema.parse(params)
  return useQuery({
    queryKey: apiQueryKeys.fiscalizationQueue(query),
    queryFn: ({ signal }) =>
      getDashboardJson(
        `/api/dashboard/fiscalization-queue${toQueryString(query)}`,
        fiscalizationQueuePageSchema,
        signal,
      ),
    enabled: apiMode === 'api',
    staleTime: Math.min(20_000, refreshIntervalMs),
    refetchInterval: (current) =>
      refreshIntervalMs * Math.min(4, 2 ** Math.max(0, current.state.fetchFailureCount)),
    refetchIntervalInBackground: false,
    retry: 1,
  })
}

export function useDashboardCapabilitiesQuery() {
  return useDashboardRead(
    apiQueryKeys.dashboardCapabilities(),
    '/api/dashboard/capabilities',
    dashboardCapabilitiesSchema,
  )
}

export function useDashboardWritebacksQuery() {
  return useDashboardRead(
    apiQueryKeys.dashboardWritebacks({}),
    '/api/dashboard/writebacks',
    dashboardWritebacksUnavailableSchema,
  )
}

export function useDashboardManualReviewQuery(
  params: DashboardManualReviewParams = {},
  enabled = true,
) {
  const query = { ...params, page: params.page ?? 1, pageSize: params.pageSize ?? 25 }
  return useDashboardRead(
    apiQueryKeys.dashboardManualReview(query),
    () => buildDashboardManualReviewPath(query),
    dashboardManualReviewSchema,
    enabled,
  )
}

export function useDashboardManualReviewCaseQuery(caseId: string, enabled = true) {
  const params = caseId ? { id: caseId } : undefined
  return useDashboardRead(
    apiQueryKeys.manualReviewByCase(caseId),
    () => `/api/dashboard/manual-review-case${toQueryString(params ?? {})}`,
    manualReviewCaseResponseSchema,
    enabled && Boolean(caseId),
  )
}

export function useDashboardReconciliationQuery() {
  return useDashboardRead(
    apiQueryKeys.dashboardReconciliation({}),
    '/api/dashboard/reconciliation',
    dashboardReconciliationSchema,
  )
}

export function useDashboardDeviceDiagnosticsQuery() {
  return useDashboardRead(
    apiQueryKeys.dashboardDevice(),
    '/api/dashboard/device',
    dashboardDeviceDiagnosticsSchema,
  )
}

export function useDashboardServiceHealthQuery(enabled = true) {
  return useDashboardRead(
    apiQueryKeys.dashboardServices(),
    '/api/dashboard/services',
    dashboardServiceHealthSchema,
    enabled,
  )
}

/** Invalidates only middleware-backed queries; mock snapshots are never fetched as fallback. */
export function useRefreshMiddlewareData() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      queryKey: apiQueryKeys.all,
      refetchType: 'active',
    })
}

export function useDashboardLogsQuery(
  params: DashboardLogsQuery | undefined,
  autoRefresh: boolean,
) {
  return useQuery({
    queryKey: apiQueryKeys.dashboardLogs(params ?? {}),
    enabled: apiMode === 'api' && Boolean(params),
    queryFn: ({ signal }) =>
      getJson(
        `/api/dashboard${toQueryString({ dashboardResource: 'logs', ...params })}`,
        dashboardLogsPageSchema,
        signal,
      ),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (autoRefresh && query.state.status === 'success' ? 30_000 : false),
  })
}
