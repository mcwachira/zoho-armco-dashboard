# Phase 2F — ZohoArmco Dashboard cross-system integration verification

**Decision: `PHASE_2F_BLOCKED`. Production release approval is not granted.** Offline verification found a reproducible invoice contract incompatibility and a pre-existing evidence-rendering exposure. The invoice issue is not corrected because Phase 2F authorizes verification and a separate approval is required before application-source changes.

Verification was performed on the local Linux Dashboard repository with synthetic data. The Windows server, Middleware, installed Gateway, production services, and customer data were not accessed. Phase 2E Middleware results below are inherited handoff evidence and were not rerun on this PC.

## A. Executive summary

- The transferred Phase 2E handoff and verification summary match their required SHA-256 hashes. The transferred Phase 2B contract and fixture hashes also match the authoritative handoff.
- Runtime is Node `v22.24.0`, pnpm `12.16.1`. Package and lockfile hashes remain unchanged.
- Current offline suite: **45 test files passed, 1 skipped; 1,028 tests passed, 8 skipped**. TypeScript, lint, and production build pass. The build retains the previously documented large JavaScript chunk warning.
- The existing synthetic browser harness passed **123/123** checks. Hallmark static verification passed for 57 files with 0 FAIL, 0 REFLEX, and 0 WARN. The current Axe review reported 0 violations on 15 routes, with seven chart SVG text nodes incomplete for manual contrast review. A repeat Hallmark render-tier invocation could not launch Chromium in this sandbox; the existing Phase 2D render/contact-sheet evidence was reviewed.
- Credit-note wire fixtures pass the BFF and browser schema. A temporary synthetic BFF → browser schema → React diagnostic probe passed for request-level and attempt-level diagnostics.
- **Invoice compatibility fails on untouched authoritative fixtures.** The repository tests explicitly expect the original invoice fixtures to receive BFF 502, then rewrite their snapshot, timeline, and evidence provenance before asserting acceptance. Legacy and enriched invoice compatibility therefore cannot be claimed.
- **Sensitive evidence is exposed on a pre-existing document-detail path.** A temporary synthetic probe showed unfamiliar credential sentinels in G03 command arguments and device responses pass the actual BFF and browser schema, then appear in expandable DOM content for a viewer. This is a production release blocker pending a separately approved correction.
- Phase 2C Gateway behavior was represented by a simulation based on the verified handoff. No installed Gateway was run or contacted.

## B. Handoff integrity and authority

Transferred files were located in `/home/mcwachira/Projects/zoho-armco-handoff/phase-2e/`. Their hashes are:

| File                                                               | SHA-256                                                            | Result                    |
| ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------- |
| `phase-2e-dashboard-integration-verification-handoff.md`           | `58eb5b5f47fbfa9f83631269f27efba8d141feaa6cc0e9aa68cc51a1ff48dfe6` | Matches required hash     |
| `zohoarmco-phase2e-verification-summary_20261219.json`             | `b9779767ad144b787ded715650ccaeb289e07f3266596e29e5eec5b36d6cf7c3` | Matches required hash     |
| `zohoarmco-phase2e-source-integrity-baseline_20261219_095550.json` | `690499c3c075c4f50d47c6852cb28df687576d05cbf7527c725b290e9ea54970` | Matches summary reference |
| `phase-2b-dashboard-handoff.md`                                    | `b52cb8297385ce6b71ff4907a329b7dbae8691cbf8caa58f8793554bba7a561f` | Matches handoff hash      |
| `phase-2b-dashboard-diagnostics.ts`                                | `04eed725cdde0c76d43eea034491b616c8e8965e133b9c2a288125ce987a727b` | Matches handoff hash      |

The duplicate Phase 2B handoff and fixture under `/home/mcwachira/Projects/phase-2b-handoff/` have the same hashes. The Dashboard's fixture copy has SHA-256 `8201f750937a22947a9c0b2521bbb33ec9d2c8f0afe84810186f6a658698850b`; it is not byte-identical to the transferred source fixture. No authoritative fixture was changed.

The transferred directory does not contain the Phase 2E Middleware interpreter, projection, route, operational-log implementation, route/projection/severity tests, or the 378-file source baseline manifest itself. Their Windows verification and manifest results remain **previously verified handoff evidence**, not independently hashed or executed on this PC. The handoff includes the complete diagnostic and log contracts used for Dashboard-side comparison; no missing Middleware implementation was reconstructed.

## C. Dashboard baseline and runtime

The actual Phase 2D closeout was found and read at `/tmp/PHASE-2D-CLOSEOUT-REPORT-2026-12-19.md`; its prior finalization report is `/tmp/PHASE-2D-FINALIZATION-REPORT-2026-12-19.md`. The updated rollback manifest is `/tmp/phase2d-finalization-rollback-20261219.json`, and the exact Phase 2D working-tree inventory is `/tmp/phase2d-closeout-working-tree-files.txt`. The saved pre-Phase-2D snapshot is `/tmp/zoho-phase-2d-20261218-233901-ty4l1y0u`; the finalization checkpoint is `/tmp/zoho-phase-2d-finalization-checkpoint-20261219.tar.gz`.

The Phase 2D contact sheet and route screenshots are under `/tmp/phase2d-final-evidence/routes/`, including `contact-sheet-1440.png`. Phase 2D's recorded 15-route visual review, previous Hallmark render, and prior Axe run were read as historical evidence. They are not represented as Phase 2F executions.

Current repository baseline before this report: branch `main`, HEAD `f67c34b9fddf2cef8f3ec3854ed12e434159756c`, 95 existing modified/untracked paths. Those owner changes were preserved. `package.json` SHA-256 is `1216f875ceff030c6a26292c496222dbaffe98ff731f6bf8c4c3570490bc7413`; `pnpm-lock.yaml` SHA-256 is `ace2bf6a11bce697e486e278315961733b4422b35fdebd30c0e3940b75b602b4`. No application dependency or runtime requirement was added. The historical package identifier `zoho-amarco-dashboard` remains unchanged for compatibility.

Commands executed:

```text
mise exec node@22.24.0 -- node --version                   → v22.24.0
mise exec node@22.24.0 -- pnpm --version                   → 12.16.1
mise exec node@22.24.0 -- pnpm test                        → 45 passed, 1 skipped file; 1,028 passed, 8 skipped tests
mise exec node@22.24.0 -- pnpm typecheck                   → PASS
mise exec node@22.24.0 -- pnpm lint                        → PASS
mise exec node@22.24.0 -- pnpm build                        → PASS; existing >500 kB chunk warning
mise exec node@22.24.0 -- pnpm exec prettier --check <focused files> → PASS
mise exec node@22.24.0 -- node scripts/verify-dashboard-browser.mjs → 123/123 PASS
node <Hallmark skill>/scripts/sloplint.mjs src --scope app --genre modern-minimal --json → 57 files, 0/0/0
```

The full-suite totals match the Phase 2D closeout totals. The discovered set has one skipped environment-gated desktop integration file and eight skipped tests; the Phase 2D report identifies the desktop test's explicit local-service and token requirements. Temporary Phase 2F probe tests were removed after execution and are not part of the suite totals.

## D. Specialist findings

Ten independent specialists completed the assigned reviews:

1. **Environment and handoff integrity:** required handoff hashes match; duplicate Phase 2B files match; missing Middleware sources are called out above; runtime and unchanged package hashes verified.
2. **Shared schema and wire contract:** diagnostic schema matches the 16 categories, confidence/outcome unions, field optionality, evidence key allowlist, and text/numeric bounds. Identified the untouched invoice fixture incompatibility.
3. **BFF/Gateway simulation:** fixed GET allowlist, identity/query forwarding, auth checks, status mapping, limits, and BFF timeout inspected. Gateway conclusion is limited to Phase 2C handoff simulation.
4. **Invoice diagnostics:** request and attempt diagnostics are separately rendered; history remains attached to attempts; result code 40 is not converted into a cause. Raw invoice envelope incompatibility is confirmed.
5. **Credit-note diagnostics:** untouched credit-note fixtures pass; original Zoho invoice ID, invoice number, and CU reference stay distinct; writeback and evidence remain separate. The current-success-after-history-failure detail drawer lacks a fixture-specific rendered assertion.
6. **Operational logs:** exact filters and additive OR severity matching preserved; derived severity is preferred for presentation while emitted severity stays available; cursor and identity behavior inspected and tested.
7. **Security/privacy:** exact historical closeout finding was recovered; synthetic unfamiliar-secret pass-through was reproduced end to end; no application correction was made.
8. **Stale browser:** authentic previous schema is committed HEAD; old strict schemas reject enriched diagnostics; no service worker or persisted browser query cache was found. Open stale clients cannot be globally proven refreshed.
9. **UI/Hallmark/accessibility:** current static scan and synthetic browser run pass; current Axe scan has no violations and one incomplete chart contrast rule (seven nodes); active branding is correct.
10. **Independent final reviewer:** no-go for release; confirms invoice and privacy gates and distinguishes offline verification from deployment readiness.

All specialists were actual agents. Their findings were reviewed and consolidated by the coordinating agent. No specialist modified application source.

## E. Authoritative schema and contract results

`src/features/api/failure-diagnostic.ts` matches the Phase 2E contract: category union `customer_pin`, `tax_configuration`, `hs_code`, `item_registration`, `receipt_opening`, `payment`, `receipt_closing`, `credit_note_reference`, `financial_discrepancy`, `device_rejection`, `device_transport`, `zoho_upstream`, `fiscal_evidence`, `reconciliation`, `writeback`, `unknown`; evidence/cause confidence `CONFIRMED | SUSPECTED | UNKNOWN`; fiscal outcome `confirmed | uncertain | not_confirmed | unknown`; required `category`, both confidence values, `summary`, `explanation`, `guidance`, `fiscalOutcome`, `evidence`; optional `observedFailure`, reconciliation/writeback states; `evidence` string/finite-number record.

The 23 evidence keys and number/string rules match the handoff. Text is bounded to 500 characters; numbers to ±1,000,000, with safe-integer and positive-attempt constraints. The optional diagnostic is absent-or-nullable; malformed optional diagnostic objects become `null`. Invoice and credit-note detail envelopes remain strict, and optional malformed fields are checked for protected values on the raw wire object before being isolated. List schemas do not accept diagnostic fields. No unrestricted passthrough schema was introduced.

Operational-log schemas preserve the authoritative query filters: `from`, `to`, `service`, `level`, `search`, `requestId`, `zohoDocumentId`, `correlationId`, `documentNumber`, `documentType`, `limit`, `cursor`. Metadata uses a strict safe projection; original emitted severity is retained. The BFF filter predicate is additive OR: emitted level **or** valid operational severity may match. Table-driven tests cover the complete authoritative truth table plus invalid-derived cases. Valid derived severity is the main label; emitted severity is disclosed. Copy/export use the same sanitized log object.

The BFF preserves request ID → Zoho document ID → correlation ID → document number precedence. Existing tests explicitly verify a conflicting request ID cannot be overridden by a lower-priority match. Cursor continuation/loop checks and successful empty pages are covered. Full combinations for every identity level were not each independently generated in Phase 2F.

## F–J. Legacy/enriched integration and presentation

| Contract case                             | Result   | Evidence                                                                 |
| ----------------------------------------- | -------- | ------------------------------------------------------------------------ |
| Legacy invoice detail, original fixture   | **FAIL** | BFF returns 502; browser schema rejects unchanged fixture                |
| Enriched invoice detail, original fixture | **FAIL** | Same unrelated envelope mismatch; test rebase is required before success |
| Legacy credit-note detail                 | **PASS** | Original fixture accepted without rebasing                               |
| Enriched credit-note detail               | **PASS** | Original request-/attempt-level fixture accepted                         |
| Legacy operational logs                   | **PASS** | Fixture/BFF/UI tests pass                                                |
| Enriched operational logs                 | **PASS** | Metadata/severity fixture and BFF/UI tests pass                          |

Invoice tests identify the mismatch rather than hiding it: `rebaseInvoiceFixture` replaces the original snapshot, changes the empty timeline to a locally generated event, and substitutes the synthetic evidence provenance. Thus the repository's current passing test count does not establish raw invoice compatibility. The transfer fixture itself was not changed.

A temporary 2-test probe passed for each of `creditNoteRequestDiagnostic` and `creditNoteAttemptDiagnostic` through the actual BFF handler, simulated Gateway-compatible GET forwarding, browser schema parsing, and the actual React `FailureDiagnostic` component. This establishes a synthetic chain for those credit-note cases only; it is not a production Gateway run.

Request diagnostics remain separate from attempt diagnostics. Historical failures remain historical when a current execution succeeds. Evidence confidence and cause confidence remain distinct. Missing receipt evidence does not establish non-issuance. Result code 40 is evidence of a rejection only and does not imply PIN, VAT, HS-code, product, concurrency, or open-receipt cause. Confirmed fiscalization with failed writeback remains distinct from fiscalization failure, and no new reconciliation/writeback eligibility rule was added.

The Phase 2E interpreter fallback remains a future Middleware-caller limitation: if `fiscalOutcome` is omitted, a receipt number may default the interpreter result to confirmed. Integrated Phase 2B callers provide explicit outcomes. Dashboard presentation does not reproduce the fallback or promote a receipt-number string into confirmed issuance. Reconciliation precedence remains authoritative.

## K–O. BFF, HTTP, limits, and timeouts

The read BFF uses fixed GET routes, validated query parameters, server-held credentials, same-origin authenticated sessions, generated request IDs, and bounded JSON parsing. Upstream 401/403 map to BFF 502; other upstream error statuses are preserved with safe upstream status context. Redirects are rejected. No mutation retry behavior was added.

Temporary synthetic probes against the actual BFF verified:

- HTTP 200 valid service response accepted; malformed and incomplete/truncated JSON rejected with 502.
- HTTP 400, 401, 403, 404, 429, 500, 502, 503, and 504 mapping verified; 401/403 become 502, others preserve their status.
- A valid JSON body with upstream `text/plain` content type is accepted. The read BFF does not currently require a JSON Content-Type; this is observed behavior, not a code change.
- Success response cap is exactly **1,048,576 bytes**. Valid synthetic JSON at 1,048,575 and 1,048,576 bytes is accepted; 1,048,577 bytes is rejected. The body used unknown log metadata padding, which the schema safely strips after parsing.
- Error response cap is exactly **16,384 bytes**. At 16,383 and 16,384 bytes the safe error code is retained; at 16,385 bytes the oversized body is ignored and the generic upstream-unavailable code is returned.
- Existing tests cover connection failures, oversize cancellation, invalid JSON, timer cleanup, and 8-second read timeout. Browser transport uses a 10-second abort and links caller cancellation to the request controller.

Previously measured Phase 2B/2C fixture sizes from the verified Windows handoff (not remeasured from Middleware source on this PC): legacy invoice 1,014 B; enriched invoice 1,830 B; legacy credit note 1,137 B; enriched credit note 2,047 B; 50-attempt invoice 40,246 B; 50-summary credit note 8,067 B; max 23-key diagnostic invoice 11,732 B. These are synthetic fixture sizes, not production maxima. A maximum operational-log page size and production maximum history remain unknown. The BFF rejects over-limit bodies; it does not truncate fiscal evidence.

Timeout boundaries: browser 10 seconds; BFF 8 seconds; Phase 2C handoff says Gateway logs 8 seconds and other reads default to 15 seconds unless runtime config overrides. BFF and Gateway log timers therefore race at about 8 seconds; on other reads the BFF may return 504 before the Gateway's default timeout response. Gateway runtime configuration/process image was not verified here. A read timeout is not evidence of fiscalization failure or non-issuance. No timeout values or retries changed.

## P–Q. Privacy and evidence-rendering security

The exact Phase 2D closeout finding is recorded in `/tmp/PHASE-2D-CLOSEOUT-REPORT-2026-12-19.md`: `DocumentDetailView.tsx` renders bounded G03 command arguments, device responses, and error text; `document-provisional.ts` permits arbitrary command argument keys. That closeout's source comparison found this surface in both the saved pre-Phase-2D baseline and the final Phase 2D tree. It was pre-existing; Phase 2D did not introduce or increase this particular path. The Phase 2E handoff independently warns that regex redaction cannot guarantee removal of unfamiliar values from arbitrary legacy exception/device text.

**Executed synthetic reproduction:** a temporary test used the actual BFF, `documentDetailSchema`, `DocumentDetailView`, and a viewer session. Synthetic `SYNTHETIC_DEVICE_PASSWORD_SENTINEL_9b2a` under an opaque command-argument key and `SYNTHETIC_OAUTH_ACCESS_SENTINEL_7f3d` in a provider response both passed the BFF (HTTP 200), survived schema parsing, and appeared in the expandable DOM evidence. Those fields have no copy/export action. React rendered them as text, so this reproduced confidentiality exposure, not HTML execution. A raw response is also stored in the existing React Query detail cache before rendering; this was confirmed by source inspection. No real credentials/data were used.

The exposure is reachable by authenticated read roles, including `viewer`. Related existing top-level invoice error, credit-note device evidence, and technical disclosure fields have weaker redaction guarantees than the new diagnostic allowlist. New diagnostic fields and operational-log fields are bounded/allowlisted, but that does not make the legacy evidence surface safe. The precise historical closeout finding is now recovered; the synthetic chain establishes pass-through for the tested unfamiliar sentinels. It does not prove every token/encoding is removed.

**Gate: blocked for production release.** The narrow proposed correction is a dedicated sanitized/allowlisted projection at the document BFF boundary (or an authoritative upstream projection) for command arguments, device/provider responses, and error strings, with synthetic sentinel checks through BFF, browser parse/cache, DOM, and any future copy/export path. No source correction was made; explicit approval is required before application changes.

Existing log clipboard/export tests cover common synthetic PIN, bearer, stack, and unapproved nested metadata cases. They do not establish comprehensive protection for unfamiliar labels/encodings. The legacy command evidence path has no clipboard or export control.

## R–S. Stale browser, release, and rollback order

The authentic previous browser/BFF schema is committed HEAD `f67c34b`. It is strict and does not accept `failureDiagnostic`. Consequently:

- Legacy credit-note response → old BFF/browser: compatible.
- Enriched response → old BFF: rejected on the additional diagnostic field.
- Enriched response → updated BFF → old browser schema: old browser parser rejects the enriched field.
- Updated BFF/browser accepts enriched credit-note responses and legacy optional diagnostics. Raw invoice fixtures remain blocked by the separate full-envelope incompatibility.

No service worker or persisted query cache was found. TanStack Query cache is in-memory with a 20-second stale time; no focus refetch or build-version display was found. Production Vite JavaScript assets are hashed; `vercel.json` has no explicit asset-cache policy. Live edge/browser cache behavior was not tested. Controlled procedure: schedule maintenance, close old Dashboard tabs, reopen the current canonical Dashboard URL, sign in, then verify a new session loads the approved bundle and performs read-only checks against still-legacy Middleware. This cannot guarantee every long-lived open tab was refreshed. Do not release enriched Middleware until stale sessions are operationally addressed; if clients cannot be controlled, a separately approved compatibility design is needed.

Release order:

1. Verify the updated Dashboard against legacy Middleware responses.
2. Obtain explicit Dashboard release approval.
3. Release the updated Dashboard and verify it against still-legacy Middleware.
4. Address stale browser sessions using the controlled refresh procedure.
5. Obtain explicit Middleware release approval.
6. Release enriched Middleware responses and run separately approved production smoke checks.

Rollback after both components are released: (1) roll back enriched Middleware responses to the compatible legacy version; (2) verify legacy response behavior; (3) roll back the Dashboard only if required. Do not roll back to strict legacy Dashboard schemas while enriched Middleware responses remain active unless compatibility is independently established.

## T. Protected business behavior

The Phase 2D independent source-diff review and current offline tests found no change to authentication/session verification, roles/route guards, endpoints/methods/request bodies, retry/poll/cache/polling behavior, reconciliation precedence, writeback eligibility, fiscalization status interpretation, duplicate-operation safeguards, receipt cancellation, or G03 device control eligibility. Read-only and operational-action transports use mocks in verification. No actual fiscalization, reconciliation, writeback, receipt cancellation, or device action was executed. No new fiscalization blocker was introduced by Phase 2F.

## U. UI, Hallmark, accessibility, and branding

Current browser verification: 123/123 checks passed; no uncaught browser exception and no API endpoint request in demo mode. It covers ZohoArmco branding, invoice/credit-note/log states, light/dark themes, keyboard Escape/focus behavior, mobile navigation, routes, and responsive overflow from 360 to 2560 px. Synthetic screenshots were created under `/tmp/dashboard-browser-P2auGT/artifacts.tmp/`.

Current Hallmark static scan: 57 files, 0 FAIL/REFLEX/WARN. The current Axe scan executed by the accessibility specialist covered 15 routes and reported zero violations; `/overview` has one incomplete `color-contrast` rule covering seven Recharts SVG text nodes, which Axe cannot judge. Manual chart contrast review remains open. A second local Axe attempt in the coordinator shell failed to launch Chromium due sandbox `crashpad` permissions; no dependency was installed. Current Hallmark render-tier attempts also could not launch Chromium in that sandbox. Phase 2D's existing render-tier, 15-route contact sheet, and screenshot evidence were reviewed, but do not substitute for this Phase 2F renderer rerun. No automated Axe result is represented as WCAG conformance.

Active `src`, `index.html`, and `public` branding search found no incorrect Amarco spelling. The historical `.hallmark` log and technical package/database identifiers are preserved compatibility/evidence records, not active UI branding.

## V–W. Verification commands, files, and restrictions

In addition to the commands in section C, temporary probes were run with the supported runtime:

```text
pnpm exec vitest run api/_lib/phase2f-security-probe.test.ts ...       → 1 passed (synthetic BFF/schema/DOM sentinel)
pnpm exec vitest run api/_lib/phase2f-chain-probe.test.ts ...          → 2 passed (credit-note BFF/schema/React chain)
pnpm exec vitest run api/_lib/phase2f-boundary-probe.test.ts ...       → 4 passed (success size + content type)
pnpm exec vitest run api/_lib/phase2f-error-boundary-probe.test.ts ... → 3 passed (error size)
pnpm exec vitest run api/_lib/phase2f-http-probe.test.ts ...           → 11 passed (HTTP statuses + malformed/incomplete bodies)
```

The temporary probe files were removed after execution. They did not change application code, fixture originals, package files, or lockfile.

**Persistent repository files created or modified by Phase 2F:** only this report, `docs/phase-2f-cross-system-integration-verification.md`. No rollback evidence was overwritten. No commit or push was created; no deployment occurred; HEAD remained unchanged. No Windows/server, Middleware, Gateway, production database/API/device, Vercel, GitHub, or live endpoint was contacted.

## X. Consolidated verification matrix

“Executed” means a command or synthetic test ran on this PC. “Static” means code/test inspection. “Handoff” means a previously verified Phase 2E/2D result. “Simulated” means Gateway forwarding was represented by a mock transport.

|   # | Requirement                             | Result   | Evidence class / note                                                                       |
| --: | --------------------------------------- | -------- | ------------------------------------------------------------------------------------------- |
|   1 | Handoff integrity                       | PASS     | Executed SHA-256 checks for five transferred files                                          |
|   2 | Repository integrity                    | PASS     | Executed status/HEAD/hash check; owner changes preserved                                    |
|   3 | Supported Node runtime                  | PASS     | Executed mise Node 22.24.0 and pnpm 12.16.1                                                 |
|   4 | Legacy invoice compatibility            | **FAIL** | Untouched authoritative fixture returns BFF 502                                             |
|   5 | Enriched invoice compatibility          | **FAIL** | Same invoice full-envelope mismatch                                                         |
|   6 | Legacy credit-note compatibility        | PASS     | Original fixture accepted                                                                   |
|   7 | Enriched credit-note compatibility      | PASS     | Original enriched fixtures accepted                                                         |
|   8 | Legacy operational-log compatibility    | PASS     | Fixture/BFF/UI tests                                                                        |
|   9 | Enriched operational-log compatibility  | PASS     | Metadata and severity fixtures/tests                                                        |
|  10 | Optional-nullable diagnostic behavior   | PASS     | Schema tests: absent/null/object                                                            |
|  11 | Malformed optional diagnostic isolation | PASS     | BFF/schema tests preserve execution detail and return null diagnostic                       |
|  12 | Strict required-field validation        | PASS     | Strict schemas reject invalid required/unrelated fields                                     |
|  13 | Request-level diagnostic presentation   | PASS     | Actual React diagnostic component; CN chain probe                                           |
|  14 | Attempt-level diagnostic presentation   | PASS     | Actual React diagnostic component; CN chain probe                                           |
|  15 | Historical attempt independence         | PASS     | Fixture/schema/UI tests; success remains current, errors remain historical                  |
|  16 | Evidence confidence                     | PASS     | Schema and presentation tests                                                               |
|  17 | Cause confidence                        | PASS     | Schema and presentation tests keep independent                                              |
|  18 | Fiscal outcome semantics                | PASS     | Schema/UI semantics preserve uncertain/not-confirmed distinctions                           |
|  19 | Writeback state separation              | PASS     | CN/invoice fixture and UI tests; no new eligibility rule                                    |
|  20 | Result code 40 interpretation           | PASS     | Test/UI evidence keeps cause unknown                                                        |
|  21 | Original emitted severity               | PASS     | Fixture/BFF/component tests                                                                 |
|  22 | Additive OR severity matching           | PASS     | Full truth-table tests                                                                      |
|  23 | Document identity precedence            | PASS     | Static order plus conflicting high-priority ID test                                         |
|  24 | Cursor behavior                         | PASS     | Continuation, query binding, loop/reuse tests                                               |
|  25 | Gateway-compatible synthetic forwarding | PASS     | Simulated Phase 2C pass-through + actual BFF; not installed Gateway                         |
|  26 | HTTP error handling                     | PASS     | Synthetic status matrix, malformed/incomplete bodies, connection failure, and timeout tests |
|  27 | Response-size boundaries                | PASS     | Actual BFF synthetic success/error tests below/at/above exact limits                        |
|  28 | Timeout behavior                        | PARTIAL  | BFF/client tests and handoff timing; Gateway runtime/race not executed                      |
|  29 | Diagnostic privacy                      | PASS     | Diagnostic allowlist, bounds, protected-value order tests                                   |
|  30 | Existing evidence-rendering privacy     | **FAIL** | Synthetic unfamiliar credential sentinels pass BFF/schema and render for viewer             |
|  31 | Clipboard protection                    | PARTIAL  | Common log sentinel tests pass; legacy command evidence has no copy action                  |
|  32 | Export protection                       | PARTIAL  | Sanitized log export tests pass; legacy command evidence has no export action               |
|  33 | Stale browser compatibility             | PARTIAL  | Old strict parser rejects enriched fields; refresh cannot guarantee all open clients        |
|  34 | Release ordering                        | PASS     | Documented; not executed                                                                    |
|  35 | Rollback ordering                       | PASS     | Documented; not executed                                                                    |
|  36 | Authentication preservation             | PASS     | Existing tests/source diff review; synthetic session                                        |
|  37 | Authorization preservation              | PASS     | Viewer/operator/admin tests; evidence path reachable by viewer                              |
|  38 | Reconciliation eligibility              | PASS     | Source-diff and existing mocked tests                                                       |
|  39 | Writeback eligibility                   | PASS     | Source-diff and existing mocked tests                                                       |
|  40 | Device control preservation             | PASS     | Existing mocked G03 tests; no physical action                                               |
|  41 | Hallmark regression                     | PARTIAL  | Static clean; render tool couldn't launch in coordinator sandbox                            |
|  42 | Accessibility regression                | PARTIAL  | Axe 0 violations; seven SVG text nodes incomplete/manual review                             |
|  43 | Responsive regression                   | PASS     | Synthetic 360–2560px browser matrix                                                         |
|  44 | ZohoArmco branding                      | PASS     | Browser checks and active-source spelling search                                            |
|  45 | Full offline test suite                 | PASS     | 45 passed files / 1 skipped; 1,028 passed / 8 skipped                                       |
|  46 | TypeScript                              | PASS     | Executed `pnpm typecheck`                                                                   |
|  47 | Lint                                    | PASS     | Executed `pnpm lint`                                                                        |
|  48 | Production build                        | PASS     | Executed build; existing large-chunk warning remains                                        |
|  49 | Synthetic browser verification          | PASS     | 123/123 checks                                                                              |
|  50 | Production restrictions                 | PASS     | No production/server/Gateway/Middleware access or writes                                    |

## Y. Release gate register and next-phase recommendations

| Gate                                                     | Classification                                             | Decision / next action                                                                                                                                                                                                 |
| -------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Untouched invoice fixture compatibility                  | Development blocker                                        | Reconcile strict invoice detail contract against the exact authoritative wire fixture without weakening unrelated required-field validation; add tests using original fixtures. Obtain approval before source changes. |
| Existing evidence-rendering exposure                     | Production release blocker                                 | Review the confirmed synthetic exposure and approve a narrow sanitized projection before release. No correction implemented.                                                                                           |
| Stale browser clients                                    | Production compatibility gate                              | Execute controlled refresh/maintenance procedure and verify deployed bundle before enriched Middleware release; unknown edge cache behavior remains.                                                                   |
| Gateway/BFF timeout race and config                      | Non-blocking offline limitation; production check deferred | Verify deployed Gateway runtime timeout config under separately approved smoke checks. Preserve no-retry semantics and never infer fiscal outcome from timeout.                                                        |
| Unknown production response maximum                      | Production-only risk                                       | Collect only separately approved synthetic/operational size telemetry; retain existing 1 MiB/16 KiB bounds and do not truncate fiscal evidence.                                                                        |
| Hallmark render-tier rerun                               | Offline verification partial                               | Retry only when renderer can launch within approved local tooling; no dependency installation required.                                                                                                                |
| Chart SVG contrast                                       | Non-blocking documented accessibility limitation           | Manually review the seven incomplete nodes; Axe reports no violations.                                                                                                                                                 |
| Three Hallmark formatting findings / two CRLF diff lines | Non-blocking inherited limitations                         | Preserve generated/historical evidence and existing owner line endings; no broad rewrite.                                                                                                                              |
| Large JavaScript chunk warning                           | Non-blocking inherited limitation                          | Bundle optimization is outside Phase 2F scope.                                                                                                                                                                         |
| Production process/cache configuration                   | Production-only verification deferred                      | Verify Vercel headers/runtime and stale bundle behavior only after separate release approval.                                                                                                                          |
| Phase 2E source/test hashes not transferred              | Handoff limitation                                         | Retain Windows handoff as provenance; do not claim those files were independently verified on this PC.                                                                                                                 |

Phase 2F completion and production approval are separate. Because the original invoice contract currently fails, Phase 2F remains blocked. Production is also blocked independently by the existing evidence exposure and invoice compatibility. Production smoke checks remain deferred.

Next phase should be limited to: (1) obtain approval for the narrow invoice contract reconciliation and privacy correction; (2) implement only those approved changes with original fixtures and sentinel regressions; (3) rerun the complete offline suite and matrix; (4) return for review before any release approval. Do not start Phase 3 or operational incident, email, device-locking, queue, or infrastructure work in this phase.

## Z. Completion decision and supported markers

**`PHASE_2F_BLOCKED`** — exact unresolved development blocker: authoritative original invoice detail fixtures fail strict BFF/browser envelope validation unless their snapshot, timeline, and evidence provenance are rewritten. The material legacy evidence-rendering exposure is separately confirmed and blocks production release. Phase 2F did not modify application source.

Supported:

`PHASE_2E_HANDOFF_FILES_LOCATED` · `PHASE_2E_HANDOFF_HASHES_VERIFIED` · `AUTHORITATIVE_CONTRACT_VERIFIED` · `SUPPORTED_NODE_22_RUNTIME_VERIFIED` · `EXISTING_OWNER_CHANGES_PRESERVED` · `PHASE_2D_IMPLEMENTATION_PRESERVED` · `LEGACY_CREDIT_NOTE_COMPATIBILITY_VERIFIED` · `ENRICHED_CREDIT_NOTE_COMPATIBILITY_VERIFIED` · `LEGACY_LOG_COMPATIBILITY_VERIFIED` · `ENRICHED_LOG_COMPATIBILITY_VERIFIED` · `REQUEST_LEVEL_DIAGNOSTICS_VERIFIED` · `ATTEMPT_LEVEL_DIAGNOSTICS_VERIFIED` · `HISTORICAL_ATTEMPT_INDEPENDENCE_VERIFIED` · `MALFORMED_OPTIONAL_DIAGNOSTIC_ISOLATION_VERIFIED` · `STRICT_BASE_SCHEMA_VALIDATION_PRESERVED` · `EVIDENCE_AND_CAUSE_CONFIDENCE_VERIFIED` · `FISCAL_OUTCOME_SEMANTICS_VERIFIED` · `WRITEBACK_STATE_SEPARATION_VERIFIED` · `ADDITIVE_OR_SEVERITY_MATCHING_VERIFIED` · `ORIGINAL_EMITTED_SEVERITY_PRESERVED` · `DOCUMENT_IDENTITY_PRECEDENCE_PRESERVED` · `CURSOR_BEHAVIOR_PRESERVED` · `GATEWAY_COMPATIBLE_SYNTHETIC_FORWARDING_VERIFIED` · `HTTP_ERROR_HANDLING_VERIFIED` · `RESPONSE_SIZE_BOUNDARIES_VERIFIED` · `TIMEOUT_BEHAVIOR_ASSESSED` · `DIAGNOSTIC_PRIVACY_ASSESSED` · `EXISTING_EVIDENCE_RENDERING_LIMITATION_INVESTIGATED` · `SENSITIVE_DATA_SENTINEL_TESTS_COMPLETED` · `STALE_BROWSER_COMPATIBILITY_ASSESSED` · `RELEASE_ORDERING_DOCUMENTED` · `ROLLBACK_ORDERING_DOCUMENTED` · `EXISTING_AUTHENTICATION_PRESERVED` · `EXISTING_AUTHORIZATION_PRESERVED` · `EXISTING_RECONCILIATION_ELIGIBILITY_PRESERVED` · `EXISTING_WRITEBACK_ELIGIBILITY_PRESERVED` · `EXISTING_DEVICE_BEHAVIOR_PRESERVED` · `NO_NEW_FISCALIZATION_BLOCKERS` · `ACCESSIBILITY_REGRESSION_VERIFIED` · `ZOHOARMCO_BRANDING_PRESERVED` · `FULL_OFFLINE_TEST_SUITE_PASSED` · `TYPESCRIPT_VERIFICATION_PASSED` · `LINT_VERIFICATION_PASSED` · `PRODUCTION_BUILD_VERIFICATION_PASSED` · `SYNTHETIC_BROWSER_VERIFICATION_PASSED` · `PACKAGE_JSON_UNCHANGED` · `PNPM_LOCKFILE_UNCHANGED` · `NO_NEW_APPLICATION_DEPENDENCIES` · `RELEASE_GATE_REGISTER_PREPARED` · `PHASE_3_HANDOFF_PREPARED` · `NO_WINDOWS_SERVER_ACCESS` · `NO_MIDDLEWARE_MODIFICATIONS` · `NO_GATEWAY_MODIFICATIONS` · `NO_PRODUCTION_SYSTEM_ACCESS` · `NO_GIT_COMMITS_CREATED` · `NO_GITHUB_PUSH` · `NO_PRODUCTION_DEPLOYMENT_PERFORMED` · `PRODUCTION_RELEASE_APPROVAL_NOT_GRANTED` · `PRODUCTION_RELEASE_BLOCKERS_IDENTIFIED` · `PRODUCTION_ONLY_VERIFICATION_DEFERRED`

Not supported: `LEGACY_INVOICE_COMPATIBILITY_VERIFIED`, `ENRICHED_INVOICE_COMPATIBILITY_VERIFIED`, `BFF_AND_BROWSER_SCHEMA_COMPATIBILITY_VERIFIED`, `HALLMARK_REGRESSION_VERIFIED` as a complete render-tier pass, `FULL_ACCESSIBILITY_CONFORMANCE`, or `PHASE_2F_COMPLETE`.

---

# Phase 2F remediation addendum — 2026-12-19

This addendum records the approved narrow remediation and final offline verification. Sections A–Z above are preserved as the original pre-remediation record, including the original FAIL results. The addendum supersedes only their completion decision and matrix results where explicitly stated.

## Remediation summary and exact invoice contract differences

The original transferred Phase 2B fixture was read directly and hash-checked (`04eed725cdde0c76d43eea034491b616c8e8965e133b9c2a288125ce987a727b`). Before correction, the actual Dashboard BFF returned 502 `UPSTREAM_CONTRACT_ERROR` for its invoice detail responses; the browser's strict `dashboardInvoiceDetailSchema` rejected the same untouched envelope. The previous successful test path had hidden the difference with `rebaseInvoiceFixture`.

The verified differences were:

| JSON path                           | Authoritative fixture                                                                                                                                                                        | Previous Dashboard expectation                                       | Correction                                                                                                              |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `request.snapshot`                  | Strict `{ invoice: { invoiceNumber, date, currency, subtotal, taxTotal, total, lines } }`; monetary/quantity fields are numeric strings.                                                     | Strict metadata `{ present: boolean, valid: boolean, version: number | null, snapshotId: string                                                                                                | null }`. The old validator reported the required metadata members missing and the `invoice` member unexpected. | Strict union of the two explicitly supported forms; source snapshot fields and decimal-string bounds remain validated. |
| `request.timeline`                  | `[]` when the source has no recorded timeline events.                                                                                                                                        | Array with `.min(1)`.                                                | Empty timeline accepted; event objects remain strict and invalid events remain rejected.                                |
| `request.evidence.evidenceSource.*` | `synthetic_fixture` for the seven provenance fields: `cuSerialNumber`, `cuInvoiceNumber`, `cuReceiptNumber`, `electronicJournal`, `qrVerificationUrl`, `fiscalizedAt`, `transmissionStatus`. | Per-field provenance enums excluded `synthetic_fixture`.             | Add that exact fixture provenance literal to each corresponding bounded enum; no arbitrary provenance strings accepted. |

These differences predate Phase 2D; source comparison against the pre-Phase-2D schema showed the same metadata snapshot and non-empty timeline assumptions. The Phase 2D test adapter preserved the mismatch by rewriting the fixture before acceptance. The authoritative handoff and fixture agree; no contract was reconstructed or changed. No invoice financial, fiscal, receipt, attempt, reconciliation, writeback, or recovery values were modified.

The pre-fix validator issue paths/types were: `request.snapshot.present` expected boolean, received missing; `request.snapshot.valid` expected boolean, received missing; `request.snapshot.version` expected nullable number, received missing; `request.snapshot.snapshotId` expected nullable string, received missing; `request.snapshot.invoice` was an unexpected strict-object key; `request.timeline` failed the minimum-one array constraint with received length 0; and each `request.evidence.evidenceSource.<field>` rejected the received string literal `synthetic_fixture` because it was absent from that field's enum. These were full-envelope BFF/browser failures, not malformed financial values.

`src/features/api/schemas.ts` now accepts the original legacy and enriched invoice envelopes. The actual BFF uses that same strict response schema. Tests use the untouched transferred fixture and verify a BFF 200 for valid responses, browser parse success, diagnostic omission/null/request/attempt behavior, malformed optional diagnostic isolation, and continued rejection of malformed required fields, unexpected snapshot fields, invalid decimal strings, invalid identities, and invalid event objects. The old adapter `src/features/api/__fixtures__/rebase-invoice.ts` was removed; no successful authoritative compatibility test rewrites source fields.

The actual BFF to browser chain was also exercised with original credit-note and log fixtures. Invoice snapshot and timeline presentation is additive and uses the actual source values. An empty timeline has neutral empty-state copy. No additional invoice history or evidence is fabricated.

## Technical evidence privacy correction

The original synthetic G03 exposure was reproduced and corrected at the authenticated Dashboard BFF boundary for document detail and document collection responses. The BFF first applies existing protected-value checks to the original wire object, then validates a bounded strict upstream DTO, checks document identity, and constructs a new safe browser DTO. It does not forward the original raw object or preserve it under another property. Existing status, auth, authorization, response-size, timeout, identity, and error handling remain in place.

The safe DTO admits known command names; bounded attempt numbers; enumerated execution/device/writeback statuses; validated timestamps; existing receipt identifiers as 1–64 digit strings; and HTTPS/HTTP verification URLs with a constrained query shape and no embedded credentials, fragments, or unapproved parameters. It keeps validated receipt, fiscal outcome, manual-review, reconciliation, writeback, attempt order/count, and safe command-stage context. It excludes arbitrary command arguments, raw command/device/provider responses, arbitrary exception text, unvalidated device/writeback results, and unapproved serial values. The browser DTO is strict and contains no raw argument, response, or error-text fields. The detail and list views render only projected evidence and neutrally state that raw device payloads are excluded from Dashboard responses; no copy/export control exposes the discarded payload.

The actual BFF privacy suite used synthetic familiar and unfamiliar sentinels (access/refresh/bearer token forms, opaque credentials, password, device PIN, connection-string value, credential-bearing URL, unknown provider value, nested objects, arrays, malformed and oversized values). All sentinels were absent from serialized BFF response bodies for the G03 evidence path; the original safe browser schema accepted the projected response. Browser tests inspected the network response, React Query cache, expanded detail DOM, visible/accessibility text, and absence of copy/export controls. Safe command names, failed status, `receiptConfirmed: false`, writeback failure, receipt IDs, safe verification URL, attempt context/order, and reconciliation IDs/state remained.

The BFF also validates and projects document collection rows. Unknown command names, unsafe receipt URL values, malformed nested command data, and raw device response fields cannot become browser-renderable evidence. The renderer does not claim those upstream values were never persisted.

### Residual privacy findings requiring separate approval

The G03 raw technical payload path is corrected. Independent adversarial testing also found other established free-text paths outside the authorized document-evidence projection:

| Path                                                                                                                       | Synthetic reproduction                                                                                                                     | Status / gate                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invoice request detail: `request.lastError.message`                                                                        | Opaque sentinel passes actual BFF validation and browser schema, then appears in viewer-accessible processing diagnostics and query cache. | Pre-existing, unrestricted upstream text; **production release blocker** pending separate scope approval and trusted field policy.                                                                                                                   |
| Invoice request diagnostic: `failureDiagnostic.summary`, `observedFailure`, `explanation`, `guidance`                      | Four independent opaque sentinels pass BFF, browser schema, viewer DOM, and cache despite known-pattern redaction.                         | Pre-existing; regex-only redaction cannot guarantee unfamiliar secret removal; **production release blocker** pending separate approval.                                                                                                             |
| Credit-note request/attempt: `request.lastError.message`, `attempt.errorDetails`, `attempt.deviceEvidence[].errorCategory` | Opaque sentinel passes BFF/browser/DOM/cache. An unexpected `deviceEvidence[].response` field is rejected with 502 and not reflected.      | The accepted free-text fields remain a **production release blocker**; raw unexpected response value is rejected.                                                                                                                                    |
| Document source snapshot text: `fiscalizationRequest.snapshot.lineItems[].name`, `.description`, `.hsCode`                 | Opaque synthetic strings remain in BFF bytes and strict safe browser DTO.                                                                  | This is source document/business content, not raw command payload. The Dashboard has no authoritative safe vocabulary to rewrite it. It remains a separate privacy policy/release gate requiring separate approval; no fiscal item data was altered. |

These paths predate the narrow G03 projection. No regex claim, allowlist name, viewer role, hidden UI, or collapsed panel is treated as proof that arbitrary text is safe. No correction to these out-of-scope paths was made. They are recorded as release blockers, not silently classified as harmless. Clipboard/export controls do not exist for the affected detail drawers; the G03 evidence UI has no such controls either. Existing sanitized operational-log copy/export tests remain separate.

## Stale clients, bounds, rendering and protected behavior

An isolated probe used authentic committed pre-Phase-2D schemas and the unchanged transferred fixture. The current BFF plus current browser accepts original legacy and enriched invoice fixtures. The old request-detail schema rejects the current enriched `failureDiagnostic` form, as well as source snapshot/timeline/provenance shapes it already rejected before this remediation. The old BFF schema likewise rejects enriched invoice diagnostics. The old `documentDetailSchema` accepts the new safe projected document DTO. A controlled maintenance window and hard browser refresh before enriched Middleware release remains required; this does not guarantee every long-lived/open client is refreshed. No service worker, cache header, feature flag, transport, or protocol was added.

| Stale-client scenario                                      | Observed result                                                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Legacy Middleware fixture → updated BFF/browser            | PASS; actual BFF returns 200 and current browser parses it.                                                                                 |
| Enriched Middleware fixture → updated BFF/browser          | PASS; actual BFF returns 200 and current browser parses it.                                                                                 |
| Original legacy wire fixture → previous strict BFF/browser | FAIL on the same pre-existing snapshot/timeline/provenance contract mismatch; this was not introduced by remediation.                       |
| Enriched fixture → previous BFF                            | FAIL; previous strict request schema rejects enriched diagnostics and authoritative source envelope.                                        |
| Updated BFF → previous browser schema                      | FAIL for enriched request detail; it rejects the new diagnostic contract. Previous document parser accepts the safe projected document DTO. |
| Enriched updated response → refreshed updated browser      | PASS; current safe DTO validates and renders through the current query path.                                                                |

Exact response limits remain 1,048,576 bytes for success bodies and 16,384 bytes for error bodies. BFF tests cover immediately below, at, and above each boundary (1,048,575/1,048,576/1,048,577 and 16,383/16,384/16,385). Existing eight-second BFF timeout and abort cleanup were tested at 7,999/8,000 ms; no limits, retries, or timeout values changed. Gateway's runtime remains unexecuted here. Its verified handoff says operational logs use 8 seconds and other reads default to 15 seconds subject to runtime configuration, so a BFF/Gateway timeout race remains documented. A timeout is not fiscal-outcome evidence.

The exact Hallmark render tier ran with the existing isolated Puppeteer/Chromium installation and normal browser security settings. It produced five screenshots at 1280×800, 1440×900, 1920×1080, 1440 full page, and 375 full page; 58 files, zero FAIL/REFLEX/WARN. The first attempt was blocked by sandbox `crashpad setsockopt: Operation not permitted`; the same existing renderer succeeded after the specifically requested local execution permission. No application dependency or package file changed.

Exact Hallmark/Axe commands:

```text
mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs src --scope app --genre modern-minimal --json
HALLMARK_PUPPETEER=/tmp/phase2d-hallmark-tools mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs /home/mcwachira/Projects/GitHub/zoho-armco-dashboard/src --scope app --genre modern-minimal --render --url http://127.0.0.1:5174/ --tier floor --json
mise exec node@22.24.0 -- node /tmp/phase2f-axe-contrast.mjs
```

Axe on `/overview` reported zero violations. It still lists the same seven chart SVG text nodes as incomplete because it cannot determine their image/SVG background. Manual rendered measurements on the “Confirmed receipts by document type” bar chart: five X-axis numeric ticks and two Y-axis category labels, Inter 12px regular (normal text; 4.5:1 threshold). In light theme, foreground `#435366` on `#ffffff` measured 7.87:1. In dark theme, foreground `#89939d` on `#12161b` measured 5.82:1. All seven exceed the threshold; chart labels and financial data were not changed. This resolves the manual contrast review, but Axe incompleteness is retained as a limitation and does not establish full accessibility conformance.

Authentication, authorization and roles were unchanged. Independent mocked regression covered auth/session, request/query/cache, reconciliation, writeback, and G03/device controls (9 files, 258 tests passed). No operational action reached a live transport. Snapshot fields, fiscal outcomes, receipt identity, reconciliation precedence, writeback eligibility, confirmation requirements, polling, cache keys/invalidation, duplicate safeguards, and retry behavior were not changed. No new fiscalization blocker or business validation was introduced.

## Final execution record

Runtime: Node `v22.24.0`; pnpm `12.16.1`. Commands run on this PC:

```text
mise exec node@22.24.0 -- pnpm test
  PASS — 47 passed test files, 1 skipped file; 1,069 passed tests, 8 skipped; 1,077 total; 117.31s.
  Phase 2D baseline: 45 passed files, 1 skipped; 1,028 passed tests, 8 skipped.
  Delta: +2 passing files and +41 passing tests; skip counts unchanged.

mise exec node@22.24.0 -- pnpm typecheck   PASS
mise exec node@22.24.0 -- pnpm lint        PASS
mise exec node@22.24.0 -- pnpm build       PASS; existing 1,222.71 kB minified JS chunk warning.
mise exec node@22.24.0 -- node scripts/verify-dashboard-browser.mjs
  PASS — 123/123 synthetic browser checks.
```

The focused BFF/privacy suites passed 70 and 12 tests respectively; focused UI/schema/reconciliation tests passed 128 tests. The protected-behavior suite passed 258 tests. Targeted formatting passed on 19 focused files with `mise exec node@22.24.0 -- pnpm exec prettier --check api/_lib/dashboard-contracts.ts api/_lib/dashboard-gateway.ts api/_lib/dashboard-diagnostics.test.ts api/_lib/document-evidence-projection.ts api/_lib/document-evidence-privacy.test.ts api/_lib/document-gateway.test.ts src/features/api/document-contracts.ts src/features/api/document-provisional.ts src/features/api/document-provisional.test.ts src/features/api/DocumentDetailView.tsx src/features/api/ApiDocuments.tsx src/features/api/ApiDocuments.test.tsx src/features/api/ApiOperationalPages.test.tsx src/features/api/reconciliation-contracts.test.ts src/features/api/schemas.ts src/features/api/schemas.test.ts src/features/api/failure-diagnostic.test.ts src/features/api/ApiRequests.test.tsx src/features/api/document-evidence-privacy.test.tsx`. The focused corrected set passed 171/171 with `mise exec node@22.24.0 -- pnpm exec vitest run src/features/api/ApiOperationalPages.test.tsx src/features/api/schemas.test.ts api/_lib/document-gateway.test.ts api/_lib/dashboard-diagnostics.test.ts`. Protected behavior passed 258/258 with `mise exec node@22.24.0 -- pnpm exec vitest run api/_lib/auth.test.ts api/_lib/writeback-gateway.test.ts api/_lib/g03-gateway.test.ts src/features/api/ManualReconciliation.test.tsx src/features/api/G03Device.test.tsx src/features/api/ApiRequests.test.tsx src/features/api/queries.test.ts src/features/api/queries.integration.test.tsx src/lib/api/client.test.ts`.

The final Phase 2F test corrections touched only synthetic expectations/fixtures: use a valid numeric receipt in the source-document presentation test; accept the authoritative empty timeline while still rejecting malformed event objects; compare captured output after JSON serialization (which omits undefined properties); and remove an unused test helper. The complete suite passes with these tests present.

Verified hashes after remediation: Phase 2E handoff `58eb5b5f47fbfa9f83631269f27efba8d141feaa6cc0e9aa68cc51a1ff48dfe6`; Phase 2E summary `b9779767ad144b787ded715650ccaeb289e07f3266596e29e5eec5b36d6cf7c3`; source-integrity baseline `690499c3c075c4f50d47c6852cb28df687576d05cbf7527c725b290e9ea54970`; Phase 2B authoritative fixture `04eed725cdde0c76d43eea034491b616c8e8965e133b9c2a288125ce987a727b`. Final package hashes are unchanged: `package.json` `1216f875ceff030c6a26292c496222dbaffe98ff731f6bf8c4c3570490bc7413`; `pnpm-lock.yaml` `ace2bf6a11bce697e486e278315961733b4422b35fdebd30c0e3940b75b602b4`.

## Remediation file manifest and rollback checkpoint

The supplemental checkpoint is `/tmp/zoho-armco-phase2f-preremediation-20261219.tar.gz` (SHA-256 `a30b69b77c6b0518eacc7130ede4a46b03e0c4cc590e7dac825b5f1896330896`). The per-file before/after SHA-256 manifest and exact incremental rollback instructions are `/tmp/zoho-armco-phase2f-remediation-rollback-20261219.json`. It covers 22 remediation files; it does not replace or overwrite the earlier Phase 2D backup/rollback evidence. Rollback was not executed.

Remediation files: `api/_lib/dashboard-contracts.ts`, `api/_lib/dashboard-gateway.ts`, `api/_lib/dashboard-diagnostics.test.ts`, test-only `api/_lib/document-gateway.test.ts`, new `api/_lib/document-evidence-projection.ts`, new `api/_lib/document-evidence-privacy.test.ts`, `src/features/api/schemas.ts`, `src/features/api/schemas.test.ts`, new `src/features/api/failure-diagnostic.test.ts`, deleted obsolete `src/features/api/__fixtures__/rebase-invoice.ts`, `src/features/api/ApiRequests.test.tsx`, `src/features/api/ApiOperationalPages.tsx`, `src/features/api/ApiOperationalPages.test.tsx`, `src/features/api/document-provisional.ts`, `src/features/api/document-provisional.test.ts`, `src/features/api/document-contracts.ts`, `src/features/api/DocumentDetailView.tsx`, `src/features/api/ApiDocuments.tsx`, `src/features/api/ApiDocuments.test.tsx`, `src/features/api/reconciliation-contracts.test.ts`, new `src/features/api/document-evidence-privacy.test.tsx`, and this report. No Middleware/Gateway source, package file, lockfile, auth implementation, or operational action handler changed. HEAD remains `f67c34b9fddf2cef8f3ec3854ed12e434159756c`; no staging, commit, push, or deployment occurred.

## Final overlay for the original 50-item verification matrix

This overlay retains the historical table and records the final status for every requirement:

|   # | Requirement                             | Final result | Evidence / remaining note                                                                          |
| --: | --------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------- |
|   1 | Handoff integrity                       | PASS         | Exact handoff and summary SHA-256 values verified.                                                 |
|   2 | Repository integrity                    | PASS         | HEAD/working tree reviewed; owner changes preserved; no stage/commit.                              |
|   3 | Supported Node runtime                  | PASS         | Node 22.24.0 and pnpm 12.16.1.                                                                     |
|   4 | Legacy invoice compatibility            | PASS         | Untouched original fixture returns BFF 200 and browser parse succeeds.                             |
|   5 | Enriched invoice compatibility          | PASS         | Untouched enriched fixtures return BFF 200 and browser parse succeeds.                             |
|   6 | Legacy credit-note compatibility        | PASS         | Original fixture and detail tests pass.                                                            |
|   7 | Enriched credit-note compatibility      | PASS         | Request/attempt diagnostic cases pass.                                                             |
|   8 | Legacy operational log compatibility    | PASS         | Original log contract tests pass.                                                                  |
|   9 | Enriched operational log compatibility  | PASS         | Metadata and derived severity contract tests pass.                                                 |
|  10 | Optional-nullable diagnostic behavior   | PASS         | Omitted, explicit null and valid diagnostic forms pass.                                            |
|  11 | Malformed optional diagnostic isolation | PASS         | Invalid optional diagnostics isolated; valid required execution detail remains.                    |
|  12 | Strict required-field validation        | PASS         | Required, unrelated, malformed financial and identity fields remain strict.                        |
|  13 | Request-level diagnostic presentation   | PASS         | Actual BFF/schema/React coverage.                                                                  |
|  14 | Attempt-level diagnostic presentation   | PASS         | Actual BFF/schema/React coverage.                                                                  |
|  15 | Historical attempt independence         | PASS         | Historical failures do not alter current success.                                                  |
|  16 | Evidence confidence                     | PASS         | Schema and presentation assertions pass.                                                           |
|  17 | Cause confidence                        | PASS         | Remains independent from evidence confidence.                                                      |
|  18 | Fiscal outcome semantics                | PASS         | Uncertain/unknown states are not strengthened.                                                     |
|  19 | Writeback state separation              | PASS         | Receipt/reconciliation/writeback remain distinct.                                                  |
|  20 | Result code 40 interpretation           | PASS         | Does not infer a specific underlying cause.                                                        |
|  21 | Original emitted severity               | PASS         | Preserved in log response and UI.                                                                  |
|  22 | Additive OR severity matching           | PASS         | Complete truth-table regression passes.                                                            |
|  23 | Document identity precedence            | PASS         | First shared identifier precedence preserved.                                                      |
|  24 | Cursor behavior                         | PASS         | Continuation and cursor validation covered.                                                        |
|  25 | Gateway-compatible synthetic forwarding | PASS         | Phase 2C forwarding contract simulated; no installed Gateway run claimed.                          |
|  26 | HTTP error handling                     | PASS         | Actual BFF synthetic status, malformed, aborted, and timeout behavior covered.                     |
|  27 | Response-size boundaries                | PASS         | 1 MiB success and 16 KiB error below/at/above tests pass.                                          |
|  28 | Timeout behavior                        | PARTIAL      | BFF timeout/cancellation passes; installed Gateway runtime race assessed from handoff only.        |
|  29 | Diagnostic privacy                      | PARTIAL      | Bounded diagnostic schema passes; legacy free-text fields remain a release blocker.                |
|  30 | Existing evidence-rendering privacy     | PARTIAL      | G03 raw payload fixed; separate legacy diagnostics and source snapshot text remain blockers.       |
|  31 | Clipboard protection                    | PASS         | G03 view has no copy control; sanitized log-copy tests pass.                                       |
|  32 | Export protection                       | PASS         | G03 view has no export control; sanitized log-export tests pass.                                   |
|  33 | Stale browser compatibility             | PARTIAL      | Authentic previous schema tested; controlled refresh required, open sessions cannot be guaranteed. |
|  34 | Release ordering                        | PASS         | Documented; not executed.                                                                          |
|  35 | Rollback ordering                       | PASS         | Documented; not executed.                                                                          |
|  36 | Authentication preservation             | PASS         | Source review and mocked auth suite pass.                                                          |
|  37 | Authorization preservation              | PASS         | Roles and viewer/operator/admin checks preserved.                                                  |
|  38 | Reconciliation eligibility              | PASS         | Existing precedence/eligibility preserved.                                                         |
|  39 | Writeback eligibility                   | PASS         | Existing rules preserved.                                                                          |
|  40 | Device control preservation             | PASS         | Mocked G03/device tests pass; no physical device action.                                           |
|  41 | Hallmark regression                     | PASS         | Static and actual render tier pass.                                                                |
|  42 | Accessibility regression                | PASS         | Axe zero violations; seven SVG nodes manually exceed contrast threshold but remain Axe-incomplete. |
|  43 | Responsive regression                   | PASS         | Synthetic browser matrix passes 123 checks.                                                        |
|  44 | ZohoArmco branding                      | PASS         | Branding preserved.                                                                                |
|  45 | Full offline test suite                 | PASS         | 47 passed files, 1 skipped; 1,069 passed, 8 skipped.                                               |
|  46 | TypeScript                              | PASS         | Full typecheck passes.                                                                             |
|  47 | Lint                                    | PASS         | Full lint passes.                                                                                  |
|  48 | Production build                        | PASS         | Build passes; existing large chunk warning remains.                                                |
|  49 | Synthetic browser verification          | PASS         | 123/123 checks.                                                                                    |
|  50 | Production restrictions                 | PASS         | No restricted systems accessed or modified.                                                        |

## Updated release gates and completion decision

| Gate                                                                         | Classification                                                                                          | Decision                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authoritative invoice snapshot/timeline/provenance compatibility and BFF 502 | Resolved development defect                                                                             | Original untouched fixtures now pass actual BFF and browser validation.                                                                                                                                                             |
| G03 command/device raw technical payload exposure                            | Resolved for the authorized document evidence path                                                      | Server-side allowlist projection, strict browser DTO, and independent sentinel regressions pass.                                                                                                                                    |
| Legacy invoice/credit-note free-text diagnostics and source snapshot text    | **Production release blocker; separate approval required for further correction**                       | Arbitrary text sentinels remain possible in the exact fields listed above. Do not treat pre-existing status as non-blocking. Establish trusted text provenance/allowlist and authorize a separate narrow correction before release. |
| Regex redaction limitations                                                  | Non-blocking for structured projected G03 fields; release-blocking where unrestricted free text remains | Regex alone is not a universal protection.                                                                                                                                                                                          |
| Stale browser                                                                | Production compatibility gate                                                                           | Use planned release order with controlled maintenance and hard refresh before enriched Middleware rollout; verify operational behavior under approved release procedure.                                                            |
| Gateway/BFF timeout race                                                     | Documented non-blocking offline limitation                                                              | Verify actual deployed runtime configuration through separately approved smoke checks.                                                                                                                                              |
| Unknown production response maximum                                          | Production-only verification deferred                                                                   | Do not infer maximum from synthetic fixtures; retain current limits and do not truncate fiscal evidence.                                                                                                                            |
| Hallmark render limitation                                                   | Resolved                                                                                                | Render tier completed with isolated tooling and narrowly approved local execution.                                                                                                                                                  |
| Chart SVG contrast                                                           | Reviewed, no measured contrast failure                                                                  | 7.87:1 light and 5.82:1 dark; Axe incompleteness remains documented.                                                                                                                                                                |
| Existing Hallmark formatting/CRLF findings                                   | Non-blocking inherited limitation                                                                       | Preserved; no broad rewrite.                                                                                                                                                                                                        |
| Existing large JavaScript chunk warning                                      | Non-blocking inherited limitation                                                                       | Build passes; optimization is outside scope.                                                                                                                                                                                        |
| Production process/cache configuration                                       | Production-only verification deferred                                                                   | No Vercel/runtime/live endpoint checks performed.                                                                                                                                                                                   |

Release ordering remains: verify Dashboard with legacy Middleware; obtain Dashboard approval; release Dashboard; verify with legacy Middleware and address stale sessions; obtain separate Middleware approval; release Middleware; perform separately approved smoke checks. If both are released and rollback is needed, roll Middleware back first, verify legacy response behavior, then roll Dashboard back only if required. No step was executed here.

**Decision:** Phase 2F.2 invoice compatibility is complete; the authorized Phase 2F.3 G03 evidence projection is complete; combined offline regression is complete. Production release approval is **not granted**. The separate unrestricted free-text privacy findings remain production blockers and require separate scope approval. Production-only verification is deferred. Do not deploy or begin Phase 3.

Supported completion markers are those evidenced in this addendum: `AUTHORITATIVE_INVOICE_FAILURE_REPRODUCED`, `EXACT_INVOICE_CONTRACT_DIFFERENCES_IDENTIFIED`, `AUTHORITATIVE_INVOICE_SCHEMA_COMPATIBILITY_CORRECTED`, `UNTOUCHED_LEGACY_INVOICE_FIXTURES_ACCEPTED`, `UNTOUCHED_ENRICHED_INVOICE_FIXTURES_ACCEPTED`, `VALID_AUTHORITATIVE_INVOICE_BFF_200_VERIFIED`, `AUTHORITATIVE_BROWSER_SCHEMA_COMPATIBILITY_VERIFIED`, `COMPATIBILITY_MASKING_TESTS_CORRECTED`, `STRICT_BASE_SCHEMA_VALIDATION_PRESERVED`, `AUTHORITATIVE_FIXTURE_HASHES_UNCHANGED`, `ORIGINAL_EVIDENCE_EXPOSURE_REPRODUCED`, `SERVER_SIDE_EVIDENCE_PROJECTION_IMPLEMENTED`, `FIELD_SPECIFIC_EVIDENCE_VALIDATION_IMPLEMENTED`, `UNRESTRICTED_TECHNICAL_PAYLOADS_EXCLUDED`, `ORIGINAL_PRIVACY_SENTINELS_BLOCKED`, `UNFAMILIAR_CREDENTIAL_SENTINELS_BLOCKED`, `SAFE_STRUCTURED_EVIDENCE_PRESERVED`, `EXPANDABLE_EVIDENCE_PRIVACY_VERIFIED`, `BROWSER_CACHE_PRIVACY_VERIFIED` (G03 document DTO only), `CREDIT_NOTE_COMPATIBILITY_PRESERVED`, `ADDITIVE_OR_SEVERITY_MATCHING_PRESERVED`, `DOCUMENT_IDENTITY_PRECEDENCE_PRESERVED`, `RESPONSE_SIZE_LIMITS_PRESERVED`, `TIMEOUT_LIMITS_PRESERVED`, `STALE_BROWSER_COMPATIBILITY_REASSESSED`, `HALLMARK_STATIC_VERIFICATION_PASSED`, `HALLMARK_RENDER_TIER_VERIFIED`, `CHART_CONTRAST_REVIEW_COMPLETED`, `AXE_VERIFICATION_PASSED`, `FULL_OFFLINE_TEST_SUITE_PASSED`, `TYPESCRIPT_VERIFICATION_PASSED`, `LINT_VERIFICATION_PASSED`, `PRODUCTION_BUILD_VERIFICATION_PASSED`, `SYNTHETIC_BROWSER_VERIFICATION_PASSED`, `ZOHOARMCO_BRANDING_PRESERVED`, `NO_NEW_FISCALIZATION_BLOCKERS`, `NO_NEW_BUSINESS_VALIDATIONS`, `PACKAGE_JSON_UNCHANGED`, `PNPM_LOCKFILE_UNCHANGED`, `NO_NEW_APPLICATION_DEPENDENCIES`, `EXISTING_OWNER_CHANGES_PRESERVED`, `REMEDIATION_ROLLBACK_MANIFEST_PREPARED`, `RELEASE_GATE_REGISTER_UPDATED`, `NO_WINDOWS_SERVER_ACCESS`, `NO_MIDDLEWARE_MODIFICATIONS`, `NO_GATEWAY_MODIFICATIONS`, `NO_PRODUCTION_SYSTEM_ACCESS`, `NO_GIT_COMMITS_CREATED`, `NO_GITHUB_PUSH`, `NO_PRODUCTION_DEPLOYMENT_PERFORMED`, and `PRODUCTION_ONLY_VERIFICATION_DEFERRED`.

Not supported: universal privacy protection across arbitrary legacy text, production readiness, `FULL_ACCESSIBILITY_CONFORMANCE`, or production release approval.

---

# Phase 2F resumption verification — 2026-12-19

This section records a fresh audit of the already-remediated working tree. It does not replace the original failure record or claim that this resumption performed the earlier source remediation.

## Resumed baseline and source integrity

- The repository began this resumption at HEAD `f67c34b9fddf2cef8f3ec3854ed12e434159756c` with 103 modified or untracked paths. The existing implementation and owner changes were preserved. This resumption retains one scoped test-only change in `src/features/api/document-evidence-privacy.test.tsx`: its browser read-path mock uses `viewer` role, matching the role from the original exposure finding. No production application source, Middleware, Gateway, auth implementation, operational action, package, or lockfile was edited. One attempt to join the BFF handler directly into the browser test was reverted after TypeScript correctly pulled server-only Node code into the browser project.
- The resumed working-tree checkpoint is `/tmp/zoho-armco-phase2f-resume-baseline-20261219.tar.gz` (SHA-256 `2e5cbf652c18272351affc43c750151f76c665551c2296b4875a1a28f644dcb7`). Its companion status inventory is `/tmp/zoho-armco-phase2f-resume-baseline-20261219.status.txt` (SHA-256 `19a629f0b76411e86e324d945b9f377797dba5d1c9610711909d12b168806602`). This is a checkpoint of the already-remediated resumed baseline, not a pre-remediation backup.
- The referenced Phase 2D closeout report, exact working-tree inventory, rollback manifest, pre-Phase-2D snapshot, and Phase 2D finalization archive are absent from `/tmp` and were not found in the transferred handoff. The Phase 2F report contains their prior summaries and quoted finding, but that is not a substitute for the missing complete artifacts. The earlier Phase 2F pre-remediation archive and per-file rollback JSON are also absent. Therefore the earlier remediation's before/after file hashes and complete Phase 2D rollback lineage could not be independently reverified. The checkpoint above protects the state observed in this resumption only.
- Handoff hashes were rechecked unchanged: Phase 2B fixture `04eed725cdde0c76d43eea034491b616c8e8965e133b9c2a288125ce987a727b`; Phase 2B handoff `b52cb8297385ce6b71ff4907a329b7dbae8691cbf8caa58f8793554bba7a561f`; Phase 2E handoff `58eb5b5f47fbfa9f83631269f27efba8d141feaa6cc0e9aa68cc51a1ff48dfe6`; Phase 2E summary `b9779767ad144b787ded715650ccaeb289e07f3266596e29e5eec5b36d6cf7c3`; source baseline `690499c3c075c4f50d47c6852cb28df687576d05cbf7527c725b290e9ea54970`. `package.json` and `pnpm-lock.yaml` remain `1216f875ceff030c6a26292c496222dbaffe98ff731f6bf8c4c3570490bc7413` and `ace2bf6a11bce697e486e278315961733b4422b35fdebd30c0e3940b75b602b4` respectively.

## Nine specialist review results

All nine requested specialist roles were staffed and their findings reviewed: baseline/contract, invoice schema, BFF/browser compatibility, privacy exposure, server projection, adversarial privacy tests, UI/Hallmark/accessibility, protected business behavior, and independent integration/regression. Agents made no edits. The independent invoice reviewer confirmed a strict bounded snapshot union, zero-event timeline support, and only the exact `synthetic_fixture` provenance literals. The actual BFF and browser tests read the transferred fixture directly; no `rebaseInvoiceFixture` reference remains. The BFF checks protected values on the original response before projection. Its G03 projection drops command arguments, raw command/device responses, exception text and unapproved values, then validates a new strict browser DTO.

## Fresh executed verification

Commands and results from the resumed Linux verification:

```text
mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --reporter=dot --maxWorkers=2
  PASS — 47 files passed, 1 skipped; 1,069 tests passed, 8 skipped (1,077 total).

mise exec node@22.24.0 -- pnpm exec vitest run api/_lib/dashboard-diagnostics.test.ts src/features/api/failure-diagnostic.test.ts src/features/api/schemas.test.ts
  PASS — 3 files, 141 tests (actual BFF and browser schema with untouched transferred fixtures).

mise exec node@22.24.0 -- pnpm exec vitest run api/_lib/document-evidence-privacy.test.ts src/features/api/document-evidence-privacy.test.tsx
  PASS — 2 files, 12 tests (actual BFF handler output, JSON-serialized handler body, detail and page projection, browser cache/expanded DOM checks).

mise exec node@22.24.0 -- pnpm exec vitest run api/_lib/auth.test.ts api/_lib/writeback-gateway.test.ts api/_lib/g03-gateway.test.ts src/features/api/ManualReconciliation.test.tsx src/features/api/G03Device.test.tsx src/features/api/ApiRequests.test.tsx src/features/api/queries.test.ts src/features/api/queries.integration.test.tsx src/lib/api/client.test.ts
  PASS — 9 files, 258 tests; all operational transports are mocked.

mise exec node@22.24.0 -- pnpm typecheck   PASS
mise exec node@22.24.0 -- pnpm lint        PASS
mise exec node@22.24.0 -- pnpm build       PASS — 3,059 modules; existing 1,222.71 kB chunk warning.
mise exec node@22.24.0 -- node scripts/verify-dashboard-browser.mjs
  PASS — 123 checks, 0 failures; responsive, theme, keyboard, detail and branding checks.
mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs src --scope app --genre modern-minimal --json
  PASS — static tier: 58 files, 0 FAIL, 0 REFLEX, 0 WARN.
mise exec node@22.24.0 -- pnpm exec prettier --check api/_lib/dashboard-contracts.ts api/_lib/dashboard-gateway.ts api/_lib/dashboard-diagnostics.test.ts api/_lib/document-evidence-projection.ts api/_lib/document-evidence-privacy.test.ts api/_lib/document-gateway.test.ts src/features/api/document-contracts.ts src/features/api/document-provisional.ts src/features/api/document-provisional.test.ts src/features/api/DocumentDetailView.tsx src/features/api/ApiDocuments.tsx src/features/api/ApiDocuments.test.tsx src/features/api/ApiOperationalPages.test.tsx src/features/api/reconciliation-contracts.test.ts src/features/api/schemas.ts src/features/api/schemas.test.ts src/features/api/failure-diagnostic.test.ts src/features/api/ApiRequests.test.tsx src/features/api/document-evidence-privacy.test.tsx
  PASS — all matched files formatted.
```

The first default `pnpm test` invocation did not produce test output after Vitest startup and was stopped. One default-parallel full-suite rerun had a single timing-sensitive failure in the existing `/device` refresh smoke test (`src/app/App.test.tsx`); that file passed alone (27/27), and a complete explicit Vitest rerun passed with the counts above. No assertion was changed or skipped. `git diff --check` still reports the two pre-existing trailing-whitespace lines in `.prettierignore` and `scripts/Test-DashboardContractInventory.ps1`; neither was changed here.

## Privacy boundary and limits

The original BFF exposure is recorded in the preserved pre-remediation section and was reproduced previously with synthetic unfamiliar sentinels. In the current BFF tests, those sentinels are absent from serialized handler responses for detail and list paths. Current browser tests independently verify a safe response shape through `fetch`, query cache and expanded DOM as a `viewer`. The browser test uses a mocked `fetch` response, and the BFF test captures `res.json` rather than a TCP/HTTP socket; this run did not perform a real browser-to-BFF network capture. A test-only attempt to join these handlers was reverted because it imported server-only Node types into the browser TypeScript project. The G03 detail view has no clipboard/export control, so discarded G03 values have no copy/export path.

The adversarial tests also prove that opaque strings in source snapshot fields, invoice `lastError.message` and diagnostic prose, and credit-note attempt/device free text still reach the BFF/browser. These paths are outside the authorized G03 raw technical evidence projection and remain production release blockers requiring a separate approved field policy. The projection is not a universal secret detector: some approved structured identifiers can contain arbitrary-looking strings within their format. No such universal claim is made.

## Render and contrast reconciliation

Hallmark static verification was repeated and passed as shown above. The render tier was not rerun: `/tmp/phase2d-hallmark-tools`, `/tmp/phase2f-hallmark-tools`, and prior screenshots are absent, and `puppeteer`, `puppeteer-core`, Playwright, and Axe are not installed in the application or isolated tool paths. `/usr/bin/chromium` exists, but the existing Hallmark renderer needed to invoke it is unavailable. No dependency was installed. The earlier report's render pass is retained as historical evidence, but this resumption cannot reproduce it. The current `.hallmark/log.json` separately records the redesign run as having no Hallmark render screenshots; it is not overwritten.

The existing `/overview` chart still has five X-axis numeric ticks and two Y-axis category labels, each Inter 12px regular, so each uses the normal-text threshold of 4.5:1. The current token remains `--chart-tick: light-dark(#435366, #89939d)`; current light/dark chart surfaces remain `#ffffff` and `#12161b`. Recalculation against those exact colors gives 7.87:1 light and 5.82:1 dark for every one of the seven nodes. The previous report's Axe result (zero violations, seven incomplete SVG contrast nodes) is historical; Axe was not rerun because its package and prior script are absent. No contrast defect was measured and no chart data or labels changed.

## Updated completion and release decision

The current evidence supports the invoice compatibility correction and the authorized G03 technical evidence projection. It does not support universal privacy protection, production approval, a fresh Hallmark render pass, or a fresh Axe pass. The following gates remain explicit:

| Gate                                                                                            | Current classification                                                                                           |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Authoritative invoice snapshot/timeline/provenance compatibility and BFF 502                    | Resolved development defect; untouched fixture tests pass.                                                       |
| G03 command/device raw technical payload exposure                                               | Resolved for the scoped document detail and collection response paths.                                           |
| Legacy invoice/credit-note diagnostic, error and snapshot free text                             | Production release blockers; separate scope/approval required.                                                   |
| Actual browser-to-BFF socket capture                                                            | Not performed; test boundaries are separately covered in-process.                                                |
| Stale browser compatibility                                                                     | Reassessed in the existing Phase 2F matrix; controlled refresh remains a production gate.                        |
| Gateway/BFF timeout race, unknown production response maximum, live runtime/cache configuration | Production-only verification deferred.                                                                           |
| Hallmark render and fresh Axe execution                                                         | Render blocked by missing isolated renderer; Axe tooling unavailable. Historical results remain clearly labeled. |
| Phase 2D exact inventory, rollback lineage and pre-remediation hashes                           | Unavailable artifacts; complete historical rollback cannot be independently verified.                            |

Matrix refresh for items whose result is clarified by this resumption (the original failure/partial rows and prior remediation overlay remain above):

|     # | Original/current prior result | Resumption result                              | Root cause, evidence and remaining limitation                                                                                                                                                   |
| ----: | ----------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1–3 | PASS                          | PASS                                           | Required transferred hashes, Node 22.24.0, pnpm 12.16.1 and current repository state rechecked. Missing Phase 2D artifacts limit historical lineage, not transferred file integrity.            |
|   4–5 | PASS in prior overlay         | PASS                                           | Actual BFF and browser schema focused tests directly consume untouched transferred invoice fixtures; no rebasing adapter remains.                                                               |
| 29–30 | PASS / PARTIAL                | PARTIAL                                        | G03 evidence projection and sentinels pass; arbitrary snapshot, invoice error/diagnostic and credit-note free-text paths remain outside scope and block production release.                     |
| 31–32 | PASS                          | PASS for scoped G03 path                       | The detail evidence component has no copy/export action; this does not sanitize the separately documented free-text paths.                                                                      |
|    33 | PARTIAL                       | PARTIAL                                        | Prior stale-browser matrix stands; open clients cannot be guaranteed refreshed. No production cache/session was accessed.                                                                       |
|    41 | PASS in prior overlay         | PARTIAL                                        | Current Hallmark static tier passed 58 files; render tier could not be rerun because the isolated Puppeteer tooling is absent.                                                                  |
|    42 | PASS in prior overlay         | PARTIAL                                        | All seven current chart text nodes calculate above 4.5:1 from current tokens and documented surfaces; Axe was not rerun because its package/script are absent.                                  |
| 45–50 | PASS                          | PASS, except #42 accessibility remains PARTIAL | Final full suite 47/1,069 pass with original skip counts; TypeScript, lint, build, browser harness, branding and non-production restrictions passed. The build retains its known chunk warning. |

Production release approval remains not granted. The current remediation is suitable for source review, but this resumption is **`PHASE_2F_BLOCKED`** because the required Phase 2D inventory/rollback evidence is unavailable and the complete render/accessibility rerun could not be reproduced. No source implementation defect was found in the two authorized corrections. Production-only verification remains deferred.

This resumption added only this report section; application-source changes made in the earlier working tree remain preserved. The resume-specific file hash and rollback record is `/tmp/zoho-armco-phase2f-resume-rollback-20261219.json`. To roll back only this report update, extract `docs/phase-2f-cross-system-integration-verification.md` from the resumed checkpoint archive. That rollback restores the report as it existed at the start of this resumption; it is not an instruction to revert the earlier Phase 2F implementation. The earlier implementation's referenced per-file rollback manifest was not available to use.

---

# Phase 2F final closeout — 2026-12-20

This closeout supersedes the 2026-12-19 resumption statements only where it records new execution. It preserves the original failures, historical render results, and earlier limitations as historical evidence. No Middleware, Gateway, Windows server, production system, GitHub, or Vercel access occurred.

## Current baseline and recovered history

- Current HEAD is `f67c34b9fddf2cef8f3ec3854ed12e434159756c`. The repository had the existing 103 modified/untracked paths at resumption and retained all of them; the final status inventory and per-file hashes are in the persistent evidence directory listed below. No index, branch, or commit operation was performed.
- A bounded search covered `/tmp/phase2d-final-evidence/`, relevant `/tmp/` Phase 2D/2F names, both `zoho-amarco-verification` and `zohoarmco-verification` user project paths, the Phase 2E handoff, and repository documentation. It found the previously recorded Phase 2F report, resume checkpoint, current report, and current synthetic evidence, but did not recover the original complete Phase 2D closeout, exact working-tree inventory, original rollback manifest, pre-Phase-2D backup, or prior render screenshots/contact sheet. The missing records remain historical evidence limitations. Per the explicit authorization, they do not block use of the current verified checkpoint and are not represented as recovered.
- Transferred fixture/handoff hashes remain unchanged: Phase 2B fixtures `04eed725cdde0c76d43eea034491b616c8e8965e133b9c2a288125ce987a727b`; Phase 2B handoff `b52cb8297385ce6b71ff4907a329b7dbae8691cbf8caa58f8793554bba7a561f`; Phase 2E handoff `58eb5b5f47fbfa9f83631269f27efba8d141feaa6cc0e9aa68cc51a1ff48dfe6`; Phase 2E summary `b9779767ad144b787ded715650ccaeb289e07f3266596e29e5eec5b36d6cf7c3`; source-integrity baseline `690499c3c075c4f50d47c6852cb28df687576d05cbf7527c725b290e9ea54970`. Repository fixture helper mirror hash is `8201f750937a22947a9c0b2521bbb33ec9d2c8f0afe84810186f6a658698850b`; it is a formatting/import-path adaptation of the transferred helper. The focused BFF tests read the transferred fixture directly; the HTTP harness uses this mirrored fixture. The untouched transferred files themselves were rehashed after the run.
- Current package hashes remain unchanged: `package.json` `1216f875ceff030c6a26292c496222dbaffe98ff731f6bf8c4c3570490bc7413`; `pnpm-lock.yaml` `ace2bf6a11bce697e486e278315961733b4422b35fdebd30c0e3940b75b602b4`.

## Current rollback checkpoint and reproducible tools

A pre-closeout archive already exists outside the repository at `/home/mcwachira/Projects/zohoarmco-verification/phase-2f-final/zohoarmco-phase2f-final-precloseout-20261219.tar.gz` (SHA-256 `399609a7f98cff8cd4a88009c5e550663ed2ed51a9e2fec824576d8044807574`). It was extracted in a separate temporary directory and checked against its file list, HEAD and package/lock contents. It preserves the then-current owner changes and working tree. A final checkpoint including this closeout report and all final source state is recorded alongside this report; its archive and manifest hashes are in `final-checkpoint-manifest.txt`. The archive does not include credentials. Rollback of this closeout means extracting the archive to a separate directory for recovery and applying only the listed per-file before-images; do not overlay an entire archive onto a later working tree.

Persistent local verification packages were restored outside the application repository. The tooling manifest records exact versions, resolution method, install commands, Chromium executable/version, environment and verification commands. Current tools: Node `22.24.0` via mise; pnpm `12.16.1`; `puppeteer-core` `26.3.0` at `/home/mcwachira/.local/share/zohoarmco-verification/hallmark`; `axe-core` `4.14.1` at `/home/mcwachira/.local/share/zohoarmco-verification/accessibility`; Chromium `/usr/bin/chromium`, `159.0.8154.58`. ESM tooling resolves packages via `createRequire(...).resolve(...)` and `import(pathToFileURL(...))`; it does not rely on `NODE_PATH`. No application dependency or package manifest changed.

## Additional evidence privacy review and correction

Independent reviewers identified two concrete holes in the first snapshot projection: fiscalization snapshot line `quantity` and `unitPrice` were copied directly and accepted as arbitrary browser strings; and some credit-note snapshot numeric/currency/duplicate identity fields were not field-constrained. These findings were reproduced with synthetic unfamiliar sentinels and corrected before this final run.

The BFF now constructs explicit request-detail and provisional-document safe DTOs after existing upstream validation and protected-value checks. Snapshot line `quantity`/`unitPrice` are retained only as finite numbers or bounded decimal strings matching the permitted numeric grammar; unfamiliar credential text and malformed numeric values are omitted. Currency, dates, status, known command/outcome fields and numeric business fields retain their field-specific bounds. Duplicate document identifiers nested inside a snapshot are projected as `null`; the authoritative top-level invoice/document identity remains available. Invoice and credit-note arbitrary diagnostics, provider exception prose, raw command/device payloads, and unrestricted nested properties are not copied. Existing structured error category, attempt number/order, stage, outcome, timestamps, fiscalization/receipt state, reconciliation and writeback state remain available.

The browser's provisional and request-detail schemas are strict safe-response schemas with matching value constraints. They reject arbitrary quantity/unit-price strings and unexpected properties. Upstream validation still runs before projection; invalid auth/protected values and malformed required upstream contracts are not made successful by dropping fields. Existing response byte limits, timeout/cancellation behavior, identity checks, HTTP status handling, role permissions, and recovery eligibility are unchanged.

The retained safe fields are not a universal secret detector. Numeric business values are preserved when they satisfy their field grammar, and authorized business identifiers/customer-facing values outside the specifically reported projected paths are not scanned for arbitrary credential-like substrings. Arbitrary source-document names/descriptions and other unprojected upstream strings require an authoritative field policy if they are to be screened. No claim of universal free-text credential detection is made. This is a remaining production privacy review gate; no Middleware contract change was made.

Privacy regression coverage now places synthetic unfamiliar, bearer-shaped, OAuth, password, PIN, device credential, connection string, URL, nested object/array, and unknown-key sentinels in the affected invoice/CN request diagnostics, snapshot descriptions, identifiers, line quantity/unit price, and attempt evidence. Safe financial totals, valid numeric quantities, top-level identity, attempt identity/outcome, known stages, and fiscal/recovery states remain. Actual HTTP tests inspect loopback response bytes; separate UI tests inspect query cache, expanded DOM, accessible text, and the mocked clipboard writer. The requests detail surfaces in scope do not export raw technical evidence; the harness captures the existing CSV export output and verifies the diagnostic sentinel is absent. The clipboard test proves the application writer receives only the safe request identifier; it does not inspect an operating-system clipboard. HTTP/cache/DOM/clipboard/export claims are therefore tied to their respective separate tests, not conflated into one socket test.

## Actual browser-to-BFF HTTP integration

The synthetic integration uses actual local loopback sockets, actual Dashboard BFF handlers, a Gateway-compatible synthetic fixture forwarder, an API-mode production build, Chromium browser transport, browser schemas, and React presentation. It uses synthetic development authentication and ephemeral ports only. It is not a run of the installed production Gateway. The eight scenarios cover untouched legacy/enriched invoice details, legacy/enriched credit-note details, operational log data, and G03, snapshot, invoice-error and credit-note-attempt sentinel fixtures. Tests capture actual serialized response bytes and verify the affected raw sentinels are absent before the browser parser/render boundary; browser UI/cache clipboard checks also run as separate component tests. The HTTP harness uses the formatted repository mirror for Phase 2B fixtures as noted above.

Command: `mise exec node@22.24.0 -- pnpm exec vitest run api/_lib/phase2f-http-integration.test.ts --config vitest.config.ts --configLoader native`. Result: **8/8 passed**. The loopback browser run also completed the existing synthetic browser harness: `mise exec node@22.24.0 -- node scripts/verify-dashboard-browser.mjs` — **123/123 checks passed**.

## Device refresh investigation

The existing parameterized `/device` refresh test in `src/app/App.test.tsx` intermittently failed in the concurrent full suite while checking an error toast after the second read. Review covered the test, the existing polling/cache behavior, fake timer setup, and mocked transport. Ten isolated executions passed; 17 route-group repetitions (51 route cases) passed after instrumentation, with the expected toast callback observed within 10 ms in those runs. The flake was not reproduced in the final full suite. No cause is established, so no timeout, retry, skip, assertion, polling interval, or app behavior was changed. The accurate disposition is investigated, not proven stable; preserve a test reliability limitation in the gate register.

## Hallmark, Axe and chart contrast

Persistent Hallmark static verification passed for 58 source files with zero FAIL, REFLEX, or WARN. The actual Hallmark renderer was restored and launched with its pinned Puppeteer/Chromium setup against synthetic invoice and credit-note request details at five viewports each, producing ten screenshots. It completed browser rendering but exited nonzero: zero hard FAIL, **14 REFLEX and 2 WARN**. The reported items include small 21px buttons, wrapping links/identifiers, a bottom-position calculation for the disclosure/drawer during full-page capture, and the mobile 11-column table. This is not a clean render-tier pass. Findings/screenshots are preserved for review. No broad redesign or speculative cosmetic edits were made; the render-tier gate remains PARTIAL and prevents an unqualified final closeout marker.

Axe ran on 11 synthetic loopback routes: **zero violations and three incomplete groups**. Each incomplete group corresponds to the seven SVG chart text nodes on `/overview`, `/writebacks`, and `/logs`; no Axe violation was reported. Manual rendered calculation covered all seven text nodes individually: five numeric x-axis ticks and two y-axis labels, Inter 12px regular on the light `#ffffff` and dark `#12161b` chart surfaces. Foregrounds are `#435366` (light) and `#89939d` (dark), giving **7.87:1 light** and **5.82:1 dark**, above the 4.5:1 normal-text threshold. No chart token/data changed. This records the seven contrast results as passing measurements, while the Axe SVG background findings remain incomplete and Axe alone is not a conformance claim.

## Final regression and matrix overlay

Final complete offline command and result:

```text
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --reporter=dot
  PASS — 48 test files passed, 1 skipped; 1,082 tests passed, 8 skipped (1,090 total).
```

Compared with the resumption baseline of 47 passing files/1,069 passing tests and the same one skipped file/eight skipped tests, this is +1 passing file and +13 passing tests, with skip counts unchanged. The delta comprises the eight HTTP integration scenarios, added BFF/browser safe-snapshot assertions, and focused privacy regression coverage; the safe diagnostic UI test scenarios were reshaped to assert projected content rather than raw upstream text. No test was removed or skipped to conceal a failure. Final `pnpm typecheck`, `pnpm lint`, targeted Prettier check, API-mode production build, and 123-check synthetic browser harness passed. Build reports the existing large JavaScript chunk warning (about 1.23 MB); no dependency was added.

| Gate / verification item                                       | Original result          | Current closeout result                                              | Classification / remaining note                                                                                                     |
| -------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Invoice fixture/schema/BFF 502                                 | FAIL                     | PASS; original fixture BFF 200 and browser schema accepted           | Resolved development defect; Phase 2F.2 remains complete.                                                                           |
| Scoped G03 raw technical evidence                              | FAIL                     | PASS; safe field projection and synthetic sentinels blocked          | Resolved for affected G03 read responses; Phase 2F.3 remains complete.                                                              |
| Snapshot quantity/unitPrice and duplicate snapshot identifiers | PARTIAL                  | PASS for field constraints and tested sentinels                      | Resolved reported paths; arbitrary free text outside this projection is not universally screened.                                   |
| Invoice diagnostic/error prose                                 | PARTIAL                  | PASS for reported projected fields and sentinels                     | Safe structured reason/stage/attempt retained; unrestricted upstream text is excluded.                                              |
| Credit-note attempt prose                                      | PARTIAL                  | PASS for reported projected fields and sentinels                     | Attempt independence/order and structured outcome retained.                                                                         |
| Browser-to-BFF socket and response bytes                       | PARTIAL                  | PASS; eight Chromium/loopback cases                                  | Synthetic fixture Gateway only; not production Gateway.                                                                             |
| Cache, expanded DOM, accessible text, clipboard, export        | PARTIAL                  | PASS in separate focused tests for affected paths                    | Clipboard writer mocked; no OS clipboard access. Existing CSV tested; no raw detail-evidence export exists.                         |
| Current rollback checkpoint                                    | PARTIAL                  | PASS; pre-closeout archive extracted and inspected separately        | Historical pre-Phase-2D rollback lineage is unavailable; current checkpoint is not equivalent to it.                                |
| Device refresh intermittent failure                            | PARTIAL                  | PARTIAL; isolated x10 and grouped x51 passed; final suite passed     | Root cause not reproduced/established; no application behavior change.                                                              |
| Hallmark static                                                | PASS                     | PASS; 58 files, zero findings                                        | No limitation.                                                                                                                      |
| Hallmark render tier                                           | NOT TESTED in resumption | PARTIAL; render executed, zero FAIL but 14 REFLEX/2 WARN, CLI exit 1 | Essential development verification gate remains unresolved.                                                                         |
| Axe                                                            | NOT TESTED in resumption | PASS for violations; 0 violations, 3 incomplete SVG groups           | Seven chart nodes manually pass contrast; incomplete SVG background calculation remains documented.                                 |
| Stale browser                                                  | PARTIAL                  | PARTIAL; prior compatibility matrix unchanged                        | Refresh ordering remains a production rollout requirement.                                                                          |
| Response limits/timeouts                                       | PASS                     | PASS                                                                 | Exact BFF limits and cancellation preserved; installed Gateway timeout race and production response maximum remain production-only. |
| Authentication, authorization, roles and business behavior     | PASS                     | PASS                                                                 | Existing mock suites and source comparison passed; no new business validation/blocker.                                              |
| Package/lockfile integrity                                     | PASS                     | PASS                                                                 | Hashes unchanged; no new app dependencies.                                                                                          |
| Production runtime/configuration                               | NOT TESTED               | NOT TESTED                                                           | Intentionally deferred; no production access/approval.                                                                              |

## Final decision and release gates

Phase 2F.2 invoice compatibility and Phase 2F.3 scoped G03 privacy remain complete. The remaining reported snapshot, invoice diagnostic and credit-note attempt exposure paths have been corrected and tested in the Dashboard BFF/browser path. Actual synthetic HTTP integration, persistent tooling, Axe execution, contrast calculations, current checkpoint, and full offline suite are complete. Historical artifact gaps are documented non-blocking limitations under the user's authorization. Production-only runtime, Gateway, response maximum and stale-client rollout checks remain deferred.

Overall closeout remains **`PHASE_2F_BLOCKED`** because the required Hallmark render-tier command executed and returned 14 REFLEX/2 WARN findings (exit 1). The app did render at all requested sizes and had no hard FAIL, but this is not an all-clear render verification. The exact render evidence and screenshots are retained; resolving those findings would require a separately scoped UI change. Arbitrary free text outside the explicitly projected response paths also remains a production privacy gate; the report does not claim universal secret detection. Production release approval is not granted.

The final package/lockfile hash check and current checkpoint manifest are in the persistent evidence directory. Rollback is limited to individual closeout-modified files using the manifest's before-images relative to the verified pre-closeout checkpoint; preserve earlier checkpoints. No reset, checkout, restore, stash, clean, branch switch, staging, commit, push, deployment, real fiscalization, reconciliation, writeback, or receipt-clearing action occurred.

---

# Phase 2F targeted Hallmark remediation — 2026-12-20

This addendum closes the render-tier development gate. Earlier Phase 2D/2F evidence and the originally reported render result remain unchanged above. This work did not reopen invoice compatibility or the G03/snapshot/invoice-diagnostic/credit-note evidence projection.

## Finding source and historical record

The earlier closeout reported 10 screenshots, 0 hard FAIL, 14 REFLEX, 2 WARN, and exit status 1. A bounded review of the repository, `.hallmark`, `/tmp`, and the persistent Phase 2F evidence found the 10 images but no raw finding JSON/stdout enumerating the 14 REFLEX findings or 2 warnings. The 10 screenshots cover invoice and credit-note request detail at 1280×800, 1440×900, 1920×1080, 1440 full-page, and 375 full-page. The earlier report's summary mentioned small controls, wrapping links/identifiers, a disclosure bottom-position result, and a mobile 11-column table; that last description is incorrect: the rendered register has **14 columns**.

The exact same installed tool/version and two route URLs were replayed **before source edits**. That replay generated 10 screenshots and returned 0 FAIL, 0 REFLEX, 0 WARN, exit 0. Since the historical per-finding output is missing and the same-route baseline replay was already clean before this correction, the former 14 individual rules and 2 warning rules cannot be assigned to exact elements or classified one by one without inventing evidence. Each historic slot remains recorded as “reported previously; rule/element association unavailable; not reproduced on same-route replay.” This limitation does not leave an active Hallmark finding. The final required render replay also passes cleanly.

The six requested specialist roles reviewed the report, skill gates, screenshots, current implementation, accessibility output, and protected behavior. They independently confirmed the request-ID table overlap, confirmed the register has 14 columns, and classified the drawer's apparent full-page bottom mismatch as a fixed-position capture artifact. They also confirmed that Tab navigation exposes row links and that the scroll container needed explicit arrow-key handling for keyboard users to reach static columns. No specialist edited application files.

## Finding register

Historic output was preserved as reported: 14 REFLEX and 2 WARN, exit 1. Per-finding raw details were absent. The following register records every reported slot without fabricating its rule ID, exact selector, viewport, or measurement:

| Historic slot | Original exact gate / element / measurement | Evidence-based classification                          | Current disposition                                    |
| ------------- | ------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| REFLEX 01     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 02     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 03     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 04     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 05     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 06     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 07     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 08     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 09     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 10     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 11     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 12     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 13     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| REFLEX 14     | Not recoverable from saved artifacts        | Historic result not attributable to a specific defect  | Same-route replay pre-change clean; final replay clean |
| WARN 01       | Not recoverable from saved artifacts        | Historic warning not attributable to a specific defect | Same-route replay pre-change clean; final replay clean |
| WARN 02       | Not recoverable from saved artifacts        | Historic warning not attributable to a specific defect | Same-route replay pre-change clean; final replay clean |

The screenshot and independent browser review separately established one genuine responsive defect, without claiming that it was one of the unpreserved Hallmark entries: at 360–390px, `.request-history-id` used max-content width and `nowrap`, extending past the Request cell and overlaying the Document link. A first attempted fix wrapped the button text; Hallmark then correctly caught five 49a Floor violations at 320px. That transient attempt was not retained. The final correction uses a one-line ellipsized visual label with the complete request ID in the DOM text, accessible name, and title. This contains the button within its cell and preserves its navigation action and full identifier.

An independent interaction check measured the detail drawer's close target at 29×29px on fine pointer and 29×44px on coarse pointer. The targeted close control is now 32×32px on fine pointer and 44×44px on coarse pointer. Other controls were measured without broad resizing: the detail copy controls are at least 36px high on desktop and 44px high on coarse pointer; the request button remains 36px high. The accessible name “Close details” and all existing disabled, loading, action, and role behavior remain.

## Responsive and interaction correction

Only the targeted request-ID table control is constrained; the semantic 14-column table, headers, values, filters, ordering, paging, business row actions, document links, receipt links, source IDs, and safe projected evidence are preserved. At the narrow widths the request-ID visual label ellipsizes; the underlying full value is still present in its text, `aria-label`, and `title`.

The focusable `role=region` named “Request history” already contained a horizontal scroller, but ArrowRight did not move it when the region itself was focused. `ApiRequests` now handles ArrowLeft/ArrowRight only when the region is the event target, moves it by 80% of its client width, and prevents the default only when movement is possible. Keys pressed inside row buttons or links continue their normal behavior. The browser regression verified Tab order through request and document actions and keyboard-driven horizontal scrolling.

Before/after browser checks used synthetic API data with the onboarding tour dismissed, the same list routes, and the pre-remediation CSS from the checkpoint for the before captures. Both invoice and credit-note tables were rendered at 360, 390, 768, 1024, 1280, 1440, 1920, and 2560px; 16 before and 16 after viewport screenshots are saved. The table scroller remained focusable and horizontally scrollable, while the document page had no horizontal overflow at any width. After correction every request button stayed within its first cell, did not overlap the Document cell, kept its complete accessible ID, and ArrowRight scrolled the table region. At 360px, invoice request button width is 111px and credit-note request button width is 111px, both 36px high; at 390px width is 115.4px, 36px high. Wider IDs retain their natural desktop width up to the cell. At the two-column boundary, CSS scroll region widths were approximately 1603px for invoice and 1690px for credit note; the page itself remained viewport-width.

Document identifier links still wrap at hyphens in narrow cells rather than being clipped or replaced, keep their existing destinations, and retain their names. Hallmark 49b is specifically about footer links, tabs, and breadcrumbs; these are table document links. No Zoho URL, identity match, query string, link role, or request-button click behavior changed. The detail drawer remains fixed to the viewport; its different bottom edge in full-page captures is a screenshot geometry artifact. Viewport captures showed no drawer placement defect, and its disclosure state, scroll, focus, and safe evidence presentation were not changed.

## Final Hallmark and accessibility results

Runtime/tool versions: Node `22.24.0` via mise, pnpm `12.16.1`, Hallmark skill `2.0.0`, Puppeteer Core `26.3.0`, Chromium `159.0.8154.58`.

Static command:

```text
mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs src --scope app --genre modern-minimal --json
  PASS — 58 files, 0 FAIL, 0 REFLEX, 0 WARN; exit 0.
```

Render command:

```text
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs /home/mcwachira/Projects/GitHub/zoho-armco-dashboard/src --scope app --genre modern-minimal --render --url 'http://127.0.0.1:5174/requests?kind=invoice&id=demo-invoice-1002' --url 'http://127.0.0.1:5174/requests?kind=credit_note&id=demo-credit-note-2002' --tier floor --json
  PASS — 10 screenshots, 0 FAIL, 0 REFLEX, 0 WARN; exit 0.
```

The five screenshots per detail URL are 1280×800, 1440×900, 1920×1080, 1440 full page, and 375 full page. Current Hallmark findings JSON is empty. The earlier 14/2 output is retained only as historical evidence and is not overwritten.

Axe 4.14.1 ran on 11 actual synthetic loopback routes in Chromium: 0 violations, 3 incomplete SVG chart groups. The seven chart text contrast calculations are unchanged and pass: 7.87:1 light, 5.82:1 dark against the normal-text 4.5:1 threshold. No color token changed. This is not a formal WCAG conformance claim.

## Final regression and protected behavior

Final full offline command:

```text
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --reporter=dot
  PASS — 48 files passed, 1 skipped; 1,083 tests passed, 8 skipped (1,091 total), exit 0.
```

Compared with the previously verified 48/1,082 passing and one skipped file/eight skipped tests, the focused keyboard interaction regression adds one passing test; no skipped count changed and no assertion was removed. `src/features/api/ApiRequests.test.tsx` passes 53/53, including arrow scrolling, preserving the full accessible request ID, and ensuring key presses inside a button do not scroll the region.

Final actual local browser-to-BFF HTTP integration: 8/8 passed. Synthetic browser harness: 123/123 passed, 0 failures. API-mode production build passed (known 1.23 MB chunk warning). Final TypeScript, lint, targeted Prettier, and package hashes are recorded in the persistent remediation evidence. No application dependency was added; `package.json` and `pnpm-lock.yaml` hashes remain unchanged.

Protected behavior comparison covers the narrowly touched request-history presentation: authentication, authorization, roles, routes, API method/body, request identity, document links, full request IDs, fiscal status values, recovery eligibility, filters, pagination, row action callbacks, polling/cache semantics, and safe evidence are unchanged. The new key handler only acts when the scroll region itself has focus. All transport and fiscal/recovery action behavior remains mocked in tests; no real operational action ran.

## Exact files, rollback, and gate register

Application/test changes are limited to:

| File                                                     | Reason                                                                                                                            |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/api/documents.css`                         | Constrain the request-ID button to its cell and ellipsize its narrow visual label without shortening the DOM/accessibility value. |
| `src/features/api/ApiRequests.tsx`                       | Preserve the full identifier as accessible text/title and add arrow-key scrolling to the already focusable 14-column region.      |
| `src/features/api/ApiRequests.test.tsx`                  | Regress arrow scrolling, full identifier name/title, and no scroll handling when a child button is focused.                       |
| `src/features/api/api-operational-pages.css`             | Correct only the drawer close target to 32×32px fine pointer and 44×44px coarse pointer.                                          |
| `docs/phase-2f-cross-system-integration-verification.md` | Preserve the historical result, document actual per-screenshot evidence, and update matrix/release gate disposition.              |

Pre-remediation checkpoint and its hashes are under `phase-2f-final/hallmark-remediation/zohoarmco-phase2f-hallmark-preremediation.tar.gz` and `pre-remediation-checkpoint.sha256`. The final per-file before/after hashes and rollback instructions are in `incremental-rollback-manifest.json`; before/after screenshot/measurement evidence, Hallmark and Axe outputs, and test output are stored in the same persistent folder. The earlier current-state checkpoint and historical backups remain untouched. `package.json` and `pnpm-lock.yaml` remain unchanged at the hashes recorded in the prior closeout.

| Release gate                                                 | Current status                  | Remaining note                                                                                                                                                         |
| ------------------------------------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hallmark static (58 files)                                   | PASS                            | 0 findings, exit 0.                                                                                                                                                    |
| Hallmark render (two request detail routes, five sizes each) | PASS                            | 0 FAIL/REFLEX/WARN, 10 screenshots, exit 0.                                                                                                                            |
| Historical 14 REFLEX / 2 WARN exact attribution              | DOCUMENTED LIMITATION           | Raw original output was unavailable; same-route replay before edits was clean and final replay is clean. No active finding or waiver is inferred from missing history. |
| Request-ID overlap at mobile widths                          | RESOLVED                        | Full ID retained in DOM/accessibility name/title; visible label fits its cell.                                                                                         |
| Horizontal table keyboard operation                          | RESOLVED                        | Focused region scrolls by ArrowLeft/ArrowRight; tab navigation remains intact.                                                                                         |
| Drawer close target                                          | RESOLVED                        | 32×32px fine pointer and 44×44px coarse pointer; accessible name preserved.                                                                                            |
| Axe                                                          | PASS WITH INCOMPLETE SVG CHECKS | 0 violations; chart SVG backgrounds remain machine-incomplete, manual contrast passes.                                                                                 |
| Privacy, arbitrary free text                                 | PRODUCTION RELEASE GATE         | Prior documented limitation remains; this presentation pass does not claim universal secret detection.                                                                 |
| Device refresh intermittent failure                          | DOCUMENTED LIMITATION           | No recurrence; original cause remains unestablished.                                                                                                                   |
| Historical Phase 2D artifacts                                | DOCUMENTED LIMITATION           | Not recovered; current rollback checkpoints remain verified and separate.                                                                                              |
| Production runtime, Gateway timeout race, response maximum   | PRODUCTION-ONLY DEFERRED        | No production or installed Gateway access.                                                                                                                             |

Final decision: the targeted Hallmark development blocker is resolved. Phase 2F.4 combined regression and Phase 2F.6 closeout are complete; the earlier privacy phase status is preserved. Phase 2F is complete for development verification. Production release approval remains not granted because of the documented arbitrary free-text privacy limitation and deferred production-only checks. No Windows server, Middleware, Gateway, production system, GitHub, or Vercel access occurred; no staging, commit, push, or deployment occurred.

## Phase 7B remediation: Phase 2F browser-suite startup configuration

The eight previously reported Phase 2F browser failures were reproduced when the test opened a stale production `dist` built with `VITE_DATA_MODE=mock`. In that build, the Dashboard correctly refused to use mock data in production mode, so the incident view never issued its expected API reads and downstream browser assertions timed out. The Phase 2F test source was restored byte-for-byte after temporary diagnostic instrumentation; no application route, BFF or authentication behavior was changed to address this test-environment issue.

Build the test artifact with the established integration configuration before running this suite:

```bash
VITE_DATA_MODE=api VITE_AUTH_MODE=development-mock mise exec node@22.24.0 -- pnpm build
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --maxWorkers=2 --reporter=dot api/_lib/phase2f-http-integration.test.ts
```

The corrected isolated suite passed once, then passed ten consecutive deterministic reruns. The full Dashboard regression also passed after this configuration correction. This evidence is synthetic loopback HTTP and Chromium verification; it does not establish production Gateway or physical-device behavior.
