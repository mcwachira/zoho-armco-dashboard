# Phase 3B Dashboard operational incident integration

**Status:** Implementation and verification record for the coordinator-reported local development runs dated 2026-12-20. This is not deployment authorization and does not activate enriched Middleware responses.

## Scope and authority

Phase 3B extends the existing ZohoArmco Dashboard operational incident history to support the current legacy incident response and the additive Phase 3A diagnostic evidence contract. It does not implement incident detection, email delivery, physical-device observation, or new fiscalization or recovery controls.

The authoritative source is the transferred Phase 3A handoff at `/home/mcwachira/Projects/zoho-armco-handoff/phase-3a/phase-3a-dashboard-incident-contract-handoff.md`. The matching synthetic source fixture is `phase-3a-operational-incidents.ts`. The handoff states that the current Middleware route remains legacy-only; enriched response activation requires separately approved release steps.

The six transferred file hashes were verified before implementation. The four files listed in `TRANSFER-SHA256.json` also matched its byte counts and hashes. The operator-supplied SHA-256 values were:

| Transferred file                                     | SHA-256                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| `dashboard-transfer-status-addendum.md`              | `87f27a9f458211a2ca4f25d217678baad35dbaaa39ab5cd91a4aa608928d7fc3` |
| `phase-3a-dashboard-incident-contract-handoff.md`    | `87c0418eab7bf8fea0f111d02e876c8f837f38f88cc445d12265fa7de0436305` |
| `phase-3a-operational-incidents.ts`                  | `0957d0001394c8c814df0e33e4817250741ed55d1969788736aea0ebb12d165b` |
| `phase-3a-receipt-observation-phase-5-dependency.md` | `6a4fd3b79502517bd9ddbdd11b629ae6347a84c6dc942ece33a1352c44b6b025` |
| `TRANSFER-README.md`                                 | `690d8ceeb9e906ed78d12a74a022a01cb898bcda6d54f655d27fe4c11b594f85` |
| `TRANSFER-SHA256.json`                               | `93e6aa132b7ac251b7779b120beb810e29bd12f1e3f92f6ac45e662390e97b35` |

## Wire contract

The Middleware endpoint remains `GET /api/dashboard/operational-incidents`. Its strict query is `{ page?, pageSize? }`, with defaults `1` and `8`, and bounds page `1..100` and pageSize `1..20`. The strict response envelope is `{ page, pageSize, total, items }`, ordered by `detectedAt DESC, id ASC`.

Each incident requires `id`, `type`, `status`, `detectedAt`, and `delivery`. Supported type values are `fiscalization_failed` and `stuck_receipt`; status values are `open` and `resolved`. The delivery object remains required and has status values `pending`, `sent`, `partial`, `failed`, or `unavailable`. Existing optional fields remain `correlationId`, `resolvedAt`, `document`, `device`, `stage`, `errorCode`, `receiptOpen`, `attemptNumber`, and `errorMessage`. A document type is `invoice` or `credit_note`.

The additive `diagnosticEvidence` item property is optional and nullable. Absent or `null` is valid for legacy and historical incidents. A present non-null value must satisfy the strict version 1 contract below. Unsupported nested properties are rejected by the evidence schema.

| Property                                | Contract                                                                                                                                                                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                               | Required literal integer `1`                                                                                                                                                                                                                                                                                |
| `documentType`                          | Required `invoice` or `credit_note`                                                                                                                                                                                                                                                                         |
| `requestId`, `attemptId`                | Required identifiers matching `[A-Za-z0-9][A-Za-z0-9_-]{0,127}`                                                                                                                                                                                                                                             |
| `attemptNumber`                         | Required positive integer, maximum `1,000,000`                                                                                                                                                                                                                                                              |
| `processingStage`                       | Optional uppercase stage matching `[A-Z][A-Z0-9_]{0,39}`                                                                                                                                                                                                                                                    |
| `startedAt`, `completedAt`              | Required ISO date-time strings with offsets                                                                                                                                                                                                                                                                 |
| `category`                              | Required enum: `customer_pin`, `tax_configuration`, `hs_code`, `item_registration`, `receipt_opening`, `payment`, `receipt_closing`, `credit_note_reference`, `financial_discrepancy`, `device_rejection`, `device_transport`, `zoho_upstream`, `fiscal_evidence`, `reconciliation`, `writeback`, `unknown` |
| `evidenceConfidence`, `causeConfidence` | Required independent values: `CONFIRMED`, `SUSPECTED`, `UNKNOWN`                                                                                                                                                                                                                                            |
| `observedFailure`                       | Required `terminal_failed_attempt` or `uncertain_attempt`                                                                                                                                                                                                                                                   |
| `fiscalOutcome`                         | Required `confirmed`, `uncertain`, `not_confirmed`, or `unknown`                                                                                                                                                                                                                                            |
| `reconciliationState`                   | Required `required`, `not_required`, or `unknown`                                                                                                                                                                                                                                                           |
| `writebackState`                        | Required `pending`, `failed`, `succeeded`, or `unknown`                                                                                                                                                                                                                                                     |
| `deviceResultCode`                      | Optional integer from `0` through `999`; zero is valid                                                                                                                                                                                                                                                      |
| `commandOutcome`                        | Optional `rejected`, `failed_before_transmission`, or `unknown`                                                                                                                                                                                                                                             |
| `originalInvoiceNumber`                 | Optional business identifier, at most 128 characters, with the authoritative allowed character set                                                                                                                                                                                                          |
| `originalZohoInvoiceId`                 | Optional 1–32 digit identifier                                                                                                                                                                                                                                                                              |
| `explanation`, `guidance`               | Required generated strings, each at most 300 characters                                                                                                                                                                                                                                                     |

Validated serialized evidence is capped at 16 KiB. The evidence contract does not contain raw exceptions, command arguments, response bodies, arbitrary nested provider payloads, authorization information, credentials, or unrestricted provider messages.

## Validation and safe BFF projection

`src/features/api/notification-contracts.ts` owns the strict shared evidence and browser response schemas. The BFF's upstream wire schema allows the single additive evidence value to enter as opaque data so the projection can validate it separately; the surrounding incident and response objects stay strict. This is not a browser-visible passthrough contract.

Before projecting or discarding optional evidence, the BFF checks the original upstream JSON for protected values using the existing protected-value check. It then validates the required legacy incident contract, projects the incident through `api/_lib/operational-incidents-projection.ts`, and validates the resulting strict browser response. Malformed optional evidence is omitted while valid incident identity, required status and the page envelope are retained. Its associated untrusted legacy diagnostic text, stage, and error code are replaced or omitted according to the projection. Invalid required incident/envelope data continues to use the established upstream contract error response.

The Dashboard does not guarantee detection of every unknown credential placed in arbitrary free text. Existing arbitrary-free-text privacy limitations remain release gates. The enriched schema limits that risk by accepting only bounded, generated explanation and guidance fields from the authoritative contract. Legacy `errorMessage` is only safe to display according to the authoritative Middleware contract; this does not establish universal secret detection. The legacy `delivery.error` field has a bounded string schema, but its exact provenance is not established by the Phase 3A handoff and the UI displays it as delivery detail. Treat unfamiliar-secret safety for that field as an unresolved privacy limitation; do not extend enriched evidence assurance to it.

## Incident identity and user-facing meaning

Fiscalization attempt identity is the incident UUID together with the authoritative tuple `[documentType, requestId, attemptId]`. Separate attempts remain separate. A historical failed attempt is not evidence that a later request failed, and a later successful attempt does not delete the historical incident.

Evidence confidence and cause confidence are displayed independently. A confirmed observation does not necessarily confirm its cause. In particular, device result code 40 does not by itself establish a PIN, VAT, HS-code, item-registration, or concurrency cause.

An `uncertain` fiscal outcome explicitly means issuance and non-issuance have not been established. It must not be presented as proof of either outcome or as permission to retry. Reconciliation and writeback state remain separate attempt-level facts. A confirmed receipt with failed writeback is not presented as an unissued receipt, and no incident grants or blocks existing recovery eligibility.

Stuck-receipt incidents are device-level episodes. The identity is a namespaced hash of configured CU identity; no document association is added without authoritative evidence. A resolved episode and a later open episode remain distinct. Dashboard presentation does not claim that physical observation or production stuck-receipt detection is operational.

The existing incident history remains in the signed-in notification surface and retains legacy pagination, refresh, and request/log/source-document links. Email delivery is presented separately from fiscal outcome. No new recovery action or incident acknowledgment is introduced.

## Current source and test map

| Responsibility                                                                  | Path                                                                        |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Shared legacy and enriched DTO schemas                                          | `src/features/api/notification-contracts.ts`                                |
| Upstream resource mapping and browser response schema                           | `api/_lib/dashboard-contracts.ts`                                           |
| BFF validation, protected-value checks, response projection dispatch            | `api/_lib/dashboard-gateway.ts`                                             |
| Incident safe projection                                                        | `api/_lib/operational-incidents-projection.ts`                              |
| Existing incident history and navigation                                        | `src/features/api/OperationalIncidentHistory.tsx`                           |
| Related presentation styles                                                     | `src/features/api/operational-incidents.css`                                |
| Dashboard-adapted fixture module; source fixture remains external and unchanged | `src/features/api/__fixtures__/phase-3a-operational-incidents.dashboard.ts` |
| Projection/contract tests                                                       | `api/_lib/operational-incidents-projection.test.ts`                         |
| Incident component tests                                                        | `src/features/api/OperationalIncidentHistory.test.tsx`                      |
| BFF transport tests                                                             | `api/_lib/dashboard-operations-gateway.test.ts`                             |
| Actual local HTTP integration tests, if enabled by the final suite              | `api/_lib/phase2f-http-integration.test.ts`                                 |

## Verification evidence

The coordinator reported the following final local development results. These are scoped to the commands and artifacts named here; they do not establish every scenario as passed.

| Verification                                                | Result                                                                                    | Evidence                                                                                                                                                                                                      |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focused local HTTP integration                              | 9/9 passed, exit 0                                                                        | `api/_lib/phase2f-http-integration.test.ts`; persistent outputs/screenshots in `/home/mcwachira/Projects/zohoarmco-verification/phase-3b/final-20261220T104800Z/`                                             |
| Focused incident component, BFF, projection, and HTTP suite | 4 files and 76 tests passed, exit 0                                                       | `src/features/api/OperationalIncidentHistory.test.tsx`, `api/_lib/dashboard-operations-gateway.test.ts`, `api/_lib/operational-incidents-projection.test.ts`, and `api/_lib/phase2f-http-integration.test.ts` |
| Full offline test suite                                     | 49 files passed, 1 skipped; 1,102 passed, 8 skipped, 1,110 total; exit 0                  | Command below                                                                                                                                                                                                 |
| TypeScript                                                  | Passed                                                                                    | `mise exec node@22.24.0 -- pnpm typecheck`                                                                                                                                                                    |
| Lint                                                        | Passed                                                                                    | `mise exec node@22.24.0 -- pnpm lint`                                                                                                                                                                         |
| Targeted formatting                                         | Passed                                                                                    | Prettier check on changed files                                                                                                                                                                               |
| API-mode production build                                   | Passed; existing chunk-size warning remains                                               | `VITE_DATA_MODE=api VITE_AUTH_MODE=development-mock mise exec node@22.24.0 -- pnpm build`                                                                                                                     |
| Synthetic browser harness                                   | 123/123 checks passed, exit 0                                                             | Output originally at `/tmp/dashboard-browser-4jqAwu/artifacts.tmp`; copied output is in `synthetic-browser/` under the persistent evidence directory                                                          |
| Hallmark static                                             | 58 checks, zero findings                                                                  | Coordinator-reported final run                                                                                                                                                                                |
| Hallmark rendered tier                                      | 5 screenshots, zero findings                                                              | Coordinator-reported final run; screenshots are in the persistent evidence directory                                                                                                                          |
| Incident rendered states                                    | Both themes at 360, 390, 768, 1024, 1280, 1440, 1920, and 2560 CSS pixels; 16 screenshots | `browser-incident-states/` and `browser-incident-results.json` in the persistent evidence directory                                                                                                           |

Full offline command:

```text
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --maxWorkers=2 --reporter=dot
```

An earlier full-suite attempt omitted `HALLMARK_PUPPETEER` and failed during Puppeteer setup in the Phase 2F HTTP suite. The later correctly configured command above passed. Preserve the setup failure as a historical diagnostic; it is not the final run and is not a product assertion failure.

The incident browser record shows no Axe violations and four incomplete contrast nodes where the popover overlay prevented Axe from determining the background. Manual measurement confirmed the opaque popover surface (`--surface`: `#fff` light, `#12161b` dark) and the actual text tokens exceed 4.5:1: `--text` is 15.75:1 light and 15.19:1 dark; `--muted` is 7.87:1 light and 9.72:1 dark; and `--green` is 6.10:1 light and 8.41:1 dark. Thus the four incomplete Axe results are measurement artifacts, with manual contrast PASS. The browser record shows zero page errors. Its 404 console entries were expected unavailable mock API routes in the synthetic harness. This is not formal WCAG conformance or production transport evidence. Integration tests check that raw malformed evidence and unfamiliar evidence sentinels do not appear in projected incident bytes; they do not establish universal secret detection in legacy `delivery.error` free text.

See `docs/phase-3b-phase-3c-combined-verification-handoff.md` for scenario-by-scenario evidence mapping and remaining partial/not-tested cases.

## Release boundaries and deferred dependencies

Phase 3B is Dashboard compatibility implementation and offline verification only. It does not authorize Dashboard deployment, enriched Middleware activation, notification activation, or cross-system production verification. The safe order remains: complete Dashboard acceptance of legacy and enriched contract fixtures; complete separate Phase 3C combined offline verification; obtain separate approval for Dashboard deployment; verify legacy Middleware compatibility; obtain separate approval before enriched Middleware activation; then perform separately authorized combined verification.

Phase 3A's database-backed requirements remain deferred and must not be marked passed by Dashboard tests. They include the actual PostgreSQL repository integration suite and repeat run; late-commit, transaction and concurrency verification; durable receipt episode lifecycle integration; historical writeback migration and database-backed eligibility; physical-call-count and JSONB check constraint behavior; receipt-observation foreign-key lifecycle; isolated Prisma migration-runner verification; actual running-process database identity; and actual worker runtime state.

Phase 4 email notification work remains separate. This phase does not send email, change recipients/preferences, activate notification delivery, or process historical backlog. Preserve the separate activation boundary, deduplication, delivery ledger, historical-backlog prevention, safe structured email evidence, and incident-failure isolation.

Phase 5 physical-device coordination remains deferred. The Dashboard must not poll or command the physical device to compensate. Production stuck-receipt eligibility requires trustworthy cross-process execution ownership, safe passive observation integration, freshness, and active-execution suppression. Unknown ownership defers qualification; only fresh healthy open observations while ownership is authoritatively idle can qualify, and only a fresh healthy closed observation can resolve. Synthetic fixtures do not prove runtime observation or production detector readiness.

Other retained production gates include arbitrary free-text privacy limits, the Gateway/BFF timeout race, unknown production response-size maxima, production runtime/worker verification, production rollback preparation, and separately approved release activity. No production release approval is implied here.
