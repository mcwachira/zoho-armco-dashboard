# Phase 7B: fiscalization queue monitoring

## Architecture

The page uses the existing authenticated Dashboard session and BFF:

`Browser → /api/dashboard/fiscalization-queue → Dashboard BFF → Public Gateway → Middleware`

The BFF uses the configured server-side `DASHBOARD_UPSTREAM_TOKEN`, the existing Gateway origin, GET-only route allowlisting, request correlation, timeout and bounded JSON reading, and `Cache-Control: no-store`. The browser receives only the validated queue DTO. The page has no fiscalization or queue mutation action.

## Contract

The BFF forwards `GET /api/dashboard/fiscalization-queue?page={1..100}&pageSize={1..20}`. Both values default to page 1 and page size 20. Duplicate and unsupported query parameters, non-decimal integers, fractional values, zero, and out-of-range values are rejected before forwarding. The maintained Vercel rewrite is `/api/dashboard/fiscalization-queue` to the existing authenticated `/api/dashboard` function.

The strict Zod contract is maintained in `src/features/api/fiscalization-queue-contract.ts` and was checked against the transferred synthetic Phase 7A fixture. It accepts the documented invoice and credit-note types and PENDING, CLAIMED, and EXECUTING scheduling states. This version requires `queuePosition: null`, `currentlyExecuting: null`, and `workerAvailability: "UNKNOWN"`. No queue position, live physical activity, or healthy worker state is inferred.

## Presentation and refresh

The page shows the summary counts supplied by Middleware, recorded row state, accepted timestamp, snapshot waiting duration, attempt count, outcome visibility, and links to existing document and request-history routes. It does not derive global counts or queue positions from the visible page. Page size is fixed at 20. The BFF contract caps page at 100; an invalidated page response moves the UI to the last available page, or page 1 for an empty result.

Automatic reads follow the existing Dashboard interval (30 seconds by default, with the configured floor), stop while the document is in the background, and use one bounded retry. Failed reads increase the next polling interval to at most four times the base interval. Manual refresh uses the same query and BFF read. TanStack Query deduplicates requests by query key; component unmount and navigation abort only the browser monitoring read.

When a refresh fails, a valid previous snapshot is retained and labeled stale. A successful empty response has its own durable-queue empty state. A 404 is described as unsupported connected Middleware only when the returned HTTP status supports that interpretation; other failures use the general unavailable wording. Demo mode does not substitute sample queue data.

## Operational limits

The primary coverage note says legacy requests may not appear. Expanded copy explains that legacy synchronous routes can be outside merged queue selection, global FIFO is not guaranteed, and restart recovery differs for requests without a durable accepted generation. PENDING, CLAIMED, and EXECUTING describe persisted scheduling state. EXECUTING does not confirm ongoing physical activity. Unknown worker availability is not a failure or healthy signal. Waiting duration is not a failure threshold or completion estimate.

The Phase 7A query is read-only and does not acquire device ownership or issue device commands. Queue visibility is optional and does not gate fiscalization. The Dashboard does not submit, claim, retry, cancel, reorder, reconcile, write back, send email, or modify incidents from this page.

## Authorization and privacy

The new resource uses the existing BFF authorization path and existing admin, operator, and viewer session roles. Server credentials stay in the BFF. Queue objects are strict and reject extra fields; the BFF also checks the raw response for configured protected values before returning it. Upstream error bodies and exceptions are not relayed to the browser. The queue endpoint is no-store. Production role/session behavior still requires coordinated release verification.

## Release dependencies

This Dashboard change does not establish that the endpoint or its Vercel/Gateway forwarding is deployed. Before production, verify the installed Public Gateway route and query forwarding, actual Dashboard roles, and live queue smoke behavior. Middleware release still requires owner-controlled migration and historical-record cutover, real PostgreSQL durability and cross-process locking tests, restart and ownership-loss safety, and physical invoice/credit-note execution checks. Phase 3C.3 and Phase 4 consolidated acceptance remains outstanding. No migration, Middleware, Gateway, production service, or deployment was changed in Phase 7B.
