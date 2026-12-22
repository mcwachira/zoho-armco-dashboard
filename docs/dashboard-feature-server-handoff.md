# Dashboard feature server handoff

The Windows stage needs non-issuing reconciliation recovery, bounded process log reads, and operational email detection and delivery history through the existing Public Gateway. Zoho Books links, theming and onboarding run entirely in the Dashboard.

## Existing contracts and implementations

- The Dashboard authenticates same-origin requests in its existing BFF. Gateway reads use the configured Dashboard read credential. The existing writeback relay checks operator/admin permissions, same-origin POST, and the configured operator mapping. It uses the existing writeback service credential and trusted user/role headers.
- Existing writeback relay endpoints are `GET` and empty-body `POST /api/dashboard/writebacks/{invoices|credit-notes}/{requestId}`. Their status and retry behavior remain the contract for requests with confirmed evidence. The Middleware also documents existing `POST /integrations/zoho/fiscalization-requests/{requestId}/zoho-writeback` and `POST /integrations/zoho/credit-note-fiscalization-requests/{requestId}/zoho-writeback` services. They consume persisted evidence and verify the Zoho writeback. See [dashboard API contract](dashboard-api-contract.md).
- `GET /api/dashboard/reconciliation`, `GET /api/dashboard/events`, the request details, and the writeback views are existing read models. Derived events describe persisted operations. The new viewer needs actual process logs including Gateway failures and Middleware startup failures.
- The documented credit-note EJ route `POST /integrations/zoho/credit-note-fiscalization-requests/{requestId}/reconcile` requires an independently verified receipt-counter range. It performs an EJ lookup without writeback. The invoice eTIMS reconciliation route has a separate immutable payload and provider capability checks. Reuse a non-issuing mechanism only where its prerequisites can be established from authoritative server data. See [credit-note EJ recovery](credit-note-ej-range-recovery.md) and [eTIMS contract status](etims-reconciliation-contract-status.md).

## Implemented Dashboard route handoff

These are the current same-origin browser routes and their fixed Gateway targets. The browser does not call the Gateway directly.

| Feature                           | Browser to Dashboard BFF                                             | BFF to Public Gateway                                         | Credential and request                                                                                                                   |
| --------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Invoice request detail            | `GET /api/dashboard/invoice?id={requestId}`                          | `GET /api/dashboard/invoices/{requestId}`                     | Existing Dashboard read bearer; strict invoice detail response, internal fiscalization request ID.                                       |
| Credit-note request detail        | `GET /api/dashboard/credit-note?id={requestId}`                      | `GET /api/dashboard/credit-notes/{requestId}`                 | Existing Dashboard read bearer; strict credit-note detail response, internal fiscalization request ID.                                   |
| Invoice manual reconciliation     | `POST /api/dashboard/writebacks/invoices/{requestId}`                | `POST /api/dashboard/reconciliation/invoices/{requestId}`     | Existing writeback bearer and trusted operator ID/role headers; browser JSON `{"action":"reconcile"}`, upstream empty body and no query. |
| Credit-note manual reconciliation | `POST /api/dashboard/writebacks/credit-notes/{requestId}`            | `POST /api/dashboard/reconciliation/credit-notes/{requestId}` | Same existing writeback credential and trusted identity; browser JSON `{"action":"reconcile"}`, upstream empty body and no query.        |
| Operational logs                  | `GET /api/dashboard?dashboardResource=logs&from=...&to=...&limit=25` | `GET /api/dashboard/logs`                                     | Existing Dashboard read bearer; the BFF removes `dashboardResource` and forwards validated filters.                                      |

The reconciliation success response is strict and contains only `requestId`, `documentType`, `confirmedReceiptEvidence`, `writebackStatus`, and the actual `message`. The request ID and document type must match the requested record. When receipt evidence is false, writeback status is `not_attempted`. The BFF uses a 25-second Gateway timeout, preserves correlation, validates the result and does not retry a timed-out mutation. Existing administrator/operations authorization remains in force.

The logs query accepts `from`, `to`, `service`, `level`, `search`, `requestId`, `zohoDocumentId`, `correlationId`, `documentNumber`, `documentType`, `limit`, and `cursor`. Dates are offset-aware ISO values in an ordered range of at most 31 days. The response is `{ items, nextCursor }`; `timestamp`, `service`, and `message` are required per entry, and the remaining log fields are optional. The BFF read budget is eight seconds. An unavailable endpoint, upstream error/timeout, invalid response, and successful empty page remain distinct from one another.

For document-specific log links, use the existing `documentLogsPath(context)` helper from `src/features/api/log-navigation.ts`. It returns `/events?logRequestId=...&logZohoDocumentId=...&logCorrelationId=...&logDocumentType=...&logDocumentNumber=...#operational-logs`, omitting unavailable values. The matching `ApiOperationalLogs` viewer maps those parameters to the log query filters. Preserve the helper rather than assembling a new URL. Request execution details use `/requests?kind=invoice&id={requestId}` or `/requests?kind=credit_note&id={requestId}` with the internal fiscalization request ID. Source document links use `/invoices?id={zohoDocumentId}` or `/credit-notes?id={zohoDocumentId}`.

The existing notification-history interface reads `GET /api/dashboard?dashboardResource=operational-incidents&page=1&pageSize=8`; the BFF forwards `GET /api/dashboard/operational-incidents` with the read bearer, request ID, an eight-second timeout, and a 1 MiB response limit. Its validated response is `{ page, pageSize, total, items }`; each incident has an ID, type, status, detected timestamp, optional document/stage/attempt/error/correlation fields, and required delivery status. See [operational email specification](dashboard-operational-email.md) for the exact incident schema and Windows behavior. Do not change the Dashboard notification history interface for Windows delivery work.

## Proposed reconciliation recovery contract

| Hop                             | HTTP request                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser to Dashboard BFF        | `POST /api/dashboard/writebacks/{invoices\|credit-notes}/{requestId}` with JSON `{"action":"reconcile"}`. No query.                               |
| Dashboard BFF to Public Gateway | `POST /api/dashboard/reconciliation/invoices/{requestId}` or `POST /api/dashboard/reconciliation/credit-notes/{requestId}`. Empty body. No query. |

`requestId` is the persisted fiscalization request identifier, with 1–128 ASCII letters, digits, underscores or hyphens and an alphanumeric first character. Use the route collection to select the request type. Permit these two fixed POST shapes under the existing writeback policy. The BFF sends the existing writeback bearer, `x-dashboard-user-id`, `x-dashboard-role` (`administrator` or `operations`), and `X-Request-ID` as on the writeback relay. Preserve the existing writeback paths and the read-only bearer scope.

The response is synchronous. Return HTTP 200 once the evidence assessment has completed. Writeback may still be pending if its actual persisted state is pending. The BFF allows 25 seconds for the Gateway POST. A 202 or malformed success body is a contract error. If the call times out, the Dashboard refreshes authoritative reads.

Exact 200 JSON fields are shown using synthetic values.

```json
{
  "requestId": "fixture-request-42",
  "documentType": "invoice",
  "confirmedReceiptEvidence": false,
  "writebackStatus": "not_attempted",
  "message": "The available evidence did not establish a receipt for this request."
}
```

| Field                      | Type and semantics                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `requestId`                | String matching the path.                                                                                                                     |
| `documentType`             | `invoice` or `credit_note`, matching the collection.                                                                                          |
| `confirmedReceiptEvidence` | Boolean based on authoritative persisted evidence after assessment.                                                                           |
| `writebackStatus`          | `not_attempted`, `pending`, `in_progress`, `succeeded`, `failed`, or `outcome_unknown`. Unconfirmed evidence requires `not_attempted`.        |
| `message`                  | Trimmed, operator-facing string of 1–500 characters. Describe the actual outcome, including already reconciled or confirmed where applicable. |

Use persisted authoritative evidence first. With confirmed evidence, reuse the document-type-specific writeback recovery service when needed, with its existing concurrency, idempotency and readback checks. Otherwise look up the existing attempt using a verified non-issuing reconciliation mechanism. Persist any established evidence through the existing safeguards. Return unresolved if evidence remains inconclusive or the lookup prerequisites cannot be established. Preserve attempts and authoritative facts. Reconciliation must never enter fiscalization, resubmit a Zoho button request, issue a receipt, or infer receipt evidence from sequence counters alone.

Use `{"error":{"code":"REQUEST_NOT_FOUND","message":"Fiscalization request not found."}}` with 404 for an unknown request of the requested type. Other expected errors use the same envelope, with 400 for malformed input, 403 for denied operator access, 409 for an incompatible active operation, and 503 for unavailable capabilities. The BFF maps a missing route (404 without `REQUEST_NOT_FOUND`, 405 or 501) to 503 `RECONCILIATION_UNAVAILABLE`, upstream authentication failure to 502, and timeouts to 504. The Dashboard does not retry the mutation automatically.

## Proposed logs contract

The browser calls `GET /api/dashboard?dashboardResource=logs&from=...&to=...&limit=25`. The BFF removes the resource selector and forwards `GET /api/dashboard/logs` with the validated query. Both requests have an empty body. Add the fixed Gateway read route using the existing Dashboard read credential and aggregate only the approved Middleware and Public Gateway log sources. Return a bounded page within the existing eight-second Dashboard read timeout and 1 MiB response limit.

| Query parameter                                                  | Validation and behavior                                                                                                                                                                                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `from`, `to`                                                     | Required ISO 8601 timestamps with UTC offsets. Inclusive, ordered, at most 31 days apart.                                                                                                                                                        |
| `service`                                                        | Optional `middleware` or `gateway`. Omitted selects both.                                                                                                                                                                                        |
| `level`                                                          | Optional `error`, `warning`, `info` or `debug`. Omitted includes records with unknown severity.                                                                                                                                                  |
| `search`                                                         | Optional trimmed 1–128 character text search over operator-visible log content.                                                                                                                                                                  |
| `requestId`, `zohoDocumentId`, `correlationId`, `documentNumber` | Optional trimmed 1–128 character exact-match values. Compare the first identifier shared by the filter and entry, in the order listed. Include the entry when that identifier matches. This supports log stages that have only some identifiers. |
| `documentType`                                                   | Optional `invoice` or `credit_note`. Exclude conflicting document types while allowing entries without a type when a supplied identifier establishes the association.                                                                            |
| `limit`                                                          | Decimal integer 1–100, default 25.                                                                                                                                                                                                               |
| `cursor`                                                         | Optional opaque token of 1–512 characters drawn from `[A-Za-z0-9._~-]`. Use with the same filters and range.                                                                                                                                     |

Return 200 JSON `{ "items": LogEntry[], "nextCursor": string | null }`. Sort newest first with a stable tie-breaker. Return at most `limit` items and use `null` on the final page. A non-null cursor must advance and accompany a nonempty page. Unavailable optional fields should be omitted.

| LogEntry field                                                                         | Type                                                                                                  |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `timestamp`, `service`, `message`                                                      | Required offset ISO timestamp, `middleware\|gateway`, and string of 1–8,192 characters, respectively. |
| `level`, `documentType`                                                                | Optional enums matching their query parameters.                                                       |
| `requestId`, `zohoDocumentId`, `correlationId`, `documentNumber`, `errorCode`, `stage` | Optional trimmed strings of 1–128 characters.                                                         |
| `errorDetails`, `metadata`                                                             | Optional redacted JSON value and redacted JSON object, respectively.                                  |
| `stackTrace`                                                                           | Optional redacted string of 1–16,384 characters.                                                      |
| `attemptNumber`                                                                        | Optional positive integer.                                                                            |

Example unstructured entry after normalization, using synthetic data.

```json
{
  "items": [
    {
      "timestamp": "2026-12-02T08:00:00Z",
      "service": "gateway",
      "message": "Fixture startup message"
    }
  ],
  "nextCursor": null
}
```

Use 400 `INVALID_QUERY` for invalid query or cursor, and 503 `LOGS_UNAVAILABLE` when approved sources are unavailable. The viewer shows its unavailable state for 404, 501, or `LOGS_UNAVAILABLE`. Other failures appear in its load error state. Response validation rejects malformed data with a contract error. Return an empty page only for a successful read with no matches. Redact credentials, headers, connection strings, tax identifiers, and unrestricted provider payloads before serialization. Expose sanitized stacks and structured details when available. The server owns source selection and never accepts a file path or command.

## Dashboard files and verification boundaries

- Recovery uses `api/_lib/dashboard-gateway.ts`, `src/lib/api/client.ts`, `src/features/api/manual-reconciliation-contract.ts`, `ManualReconciliation.tsx`, `manual-recovery.ts`, and the existing `WritebackRecovery.tsx`. Synthetic cases are exercised by `api/_lib/writeback-gateway.test.ts` and `src/features/api/ManualReconciliation.test.tsx`.
- Logs use `api/dashboard.ts`, `api/_lib/dashboard-contracts.ts`, `api/_lib/dashboard-gateway.ts`, and `src/features/api/{ApiOperationalLogs,log-contracts,log-navigation,queries,queryKeys}`. The viewer extends System events and defaults to yesterday through today in UTC. Opt-in refresh runs on the first page at 30-second intervals for up to five minutes while the tab is active and reads are succeeding. The routing and viewer tests use structured and unstructured fixtures in `src/features/api/__fixtures__/operational-logs.ts`.
- Zoho Books links use organization `941141787` on `books.zoho.com` with the original Zoho document ID. The organization-scoped browser format is `/app/941141787#/invoices/{invoiceId}` or `/app/941141787#/creditnotes/{creditNoteId}`. The [Zoho regional domain mapping](https://www.zoho.com/books/api/v4/introduction/) and [Zoho's organization-scoped app link example](https://help.zoho.com/portal/es/community/topic/customer-payment-alerts-in-zoho-cliq) support the origin and organization-scoped shell. The [invoice browser link](https://help.zoho.com/portal/en/community/topic/please-add-organisation-id-to-invoice-link-and-switch-to-proper-organisation) and [credit-note record link example](https://github.com/TheWorkflowAcademy/Advanced-Item-Tracking-in-Zoho-Analytics/blob/master/inventory_records.sql#L824) show the module fragments. The actual tenant and its authenticated URLs still need confirmation.
- The tour records completion or dismissal in versioned, email-scoped local storage for the current browser/device. Replay is available in the user menu. It requires no Windows changes.
- The proposed Gateway routes, runtime log formats/source locations, and safe automatic lookup coverage still need verification on Windows. Synthetic test responses only exercise Dashboard behavior. No live recovery, fiscalization, or Windows changes were made.

## Proposed operational email history

The browser uses `GET /api/dashboard?dashboardResource=operational-incidents&page=1&pageSize=8` through the existing authenticated BFF. The BFF forwards the fixed `GET /api/dashboard/operational-incidents` route with the existing Dashboard read credential and request ID. No request body. Middleware owns an approved incident history projection. The Public Gateway needs a read-only forwarding rule and preserves the query and safe status codes. The BFF uses the existing eight-second timeout and 1 MiB response limit. The existing bell loads history on demand.

The query accepts integer `page` 1–100 and `pageSize` 1–20, defaulting to 1 and 8. HTTP 200 returns `{ page, pageSize, total, items }` with a persisted total and strictly validated incident records. HTTP 400 indicates invalid query, and 503 `OPERATIONAL_INCIDENTS_UNAVAILABLE` indicates that the history capability cannot supply a read. Normal authentication failures and Gateway error handling use the existing boundary. The [operational email specification](dashboard-operational-email.md) defines the exact item schema, incident correlation, recipients, bounded retry and deduplication semantics, HTML and plain-text template fields, and Windows fixture acceptance cases.

Windows detects abandoned open receipts using authoritative G03 state and operation ownership, and detects fiscalization failures from persisted transitions. Detection and delivery run outside the Dashboard and neither touches receipt closure nor blocks fiscal operations. Windows must verify an existing mail transport and a private eligible-account source. The Dashboard exposes delivery counts and statuses through the existing read scope.

## Requests execution detail investigation

The existing Gateway reads are `GET /api/dashboard/invoices/{requestId}` and `GET /api/dashboard/credit-notes/{requestId}`. The Dashboard adds server-side field path and type diagnostics without exposing values. The deployed frontend contains the prior snapshot correction. Anonymous 401 responses prevent identifying the failing authenticated upstream shape or confirming the production BFF validator revision. No new Requests endpoint or verified Windows DTO change has been established. Use the [read-only Requests procedure](dashboard-requests-502-investigation.md) to identify the mismatch before altering the contract.

## Overview aggregates

The existing `GET /api/dashboard/overview?createdFrom=...&createdTo=...` supplies grouped persisted fiscalization counts. Point-in-time services use `GET /api/dashboard/services`. See the [Overview metric verification report](dashboard-overview-metrics.md) for sources, date semantics, and unsupported aggregates. The Dashboard features here do not depend on speculative Overview endpoints.
