# Phase 3B to Phase 3C combined verification handoff

**Purpose:** define the Dashboard state and evidence that Phase 3C must verify against the unchanged Phase 3A handoff. This is not Phase 3C execution, Middleware response activation, or deployment approval.

## Handoff status

The coordinator reports that the Dashboard implementation supports legacy and optional enriched incident responses in the tested local scope. The full offline suite passed 49 files with 1 skipped, 1,102 passing tests and 8 skipped tests (1,110 total), exit 0. The focused component/BFF/projection/HTTP run passed 4 files and 76 tests; focused local HTTP integration passed 9/9; the synthetic browser harness passed 123/123. TypeScript, lint, targeted formatting, API-mode build, Hallmark static, and Hallmark rendered verification were reported passing. Exact commands and scope are recorded below. Individual scenarios without direct evidence remain PARTIAL or NOT TESTED in the matrix. This is not Phase 3C execution, Middleware activation, or deployment approval.

Evidence is under `/home/mcwachira/Projects/zohoarmco-verification/phase-3b/final-20261220T104800Z/`. It includes browser incident result JSON, responsive screenshots for both themes and eight widths, actual integration artifacts, and the synthetic browser result copied from its temporary artifact directory. The full suite command was:

```text
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --maxWorkers=2 --reporter=dot
```

The focused 4-file command was:

```text
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native src/features/api/OperationalIncidentHistory.test.tsx api/_lib/dashboard-operations-gateway.test.ts api/_lib/operational-incidents-projection.test.ts api/_lib/phase2f-http-integration.test.ts
```

The HTTP file's final run passed 9/9 tests, exit 0. TypeScript and lint used `mise exec node@22.24.0 -- pnpm typecheck` and `mise exec node@22.24.0 -- pnpm lint`. Targeted changed-file formatting passed. API build used `VITE_DATA_MODE=api VITE_AUTH_MODE=development-mock mise exec node@22.24.0 -- pnpm build` and retained the known bundle chunk-size warning. Hallmark static covered 58 files with zero findings; the rendered tier produced five screenshots with zero findings. The synthetic browser harness produced 123/123 with exit 0. A previous full run without `HALLMARK_PUPPETEER` failed during Puppeteer setup; it is preserved as a diagnostic and superseded by the configured final run.

The browser incident artifact reports no Axe violations and four incomplete color-contrast nodes because the overlay confused Axe's background computation. Manual review confirmed the popover has opaque `--surface` (`#fff` light, `#12161b` dark). Measured foreground contrast against that surface is: `--text` 15.75:1 light and 15.19:1 dark; `--muted` 7.87:1 light and 9.72:1 dark; `--green` 6.10:1 light and 8.41:1 dark. All exceed the 4.5:1 threshold, so the incomplete checks are manually resolved as passing contrast measurements. Axe reported zero violations. The browser artifact reports zero page errors; its console 404s were expected unavailable mock API routes. This does not constitute formal WCAG conformance, and there was no separate screen-reader review.

The coordinator-reported Hallmark commands were:

```text
mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs src --scope app --genre modern-minimal --json
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- node /home/mcwachira/.agents/skills/hallmark/scripts/sloplint.mjs src --scope app --genre modern-minimal --render --url http://127.0.0.1:5188/ --tier floor --json
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- node scripts/verify-dashboard-browser.mjs
```

Hallmark static reported 58 checked files and zero findings. Rendered verification reported five screenshots and zero findings. The synthetic browser harness reported 123/123. These route and harness results do not replace the evidence gaps called out individually in the 80-scenario matrix.

## Authoritative inputs

Phase 3C must use the unchanged files under `/home/mcwachira/Projects/zoho-armco-handoff/phase-3a/`:

- `phase-3a-dashboard-incident-contract-handoff.md`
- `phase-3a-operational-incidents.ts`
- `phase-3a-receipt-observation-phase-5-dependency.md`
- `dashboard-transfer-status-addendum.md`
- `TRANSFER-README.md`
- `TRANSFER-SHA256.json`

The Phase 3B run must preserve and report the source hashes. Dashboard fixture import adaptation belongs in a separate Dashboard module; do not rewrite the transferred fixture source to suit the Dashboard test environment.

## Contract to verify

The exact route remains `GET /api/dashboard/operational-incidents`, with strict `{ page?, pageSize? }`, default page 1/pageSize 8, page bound 1–100, pageSize bound 1–20, strict `{ page, pageSize, total, items }` response, and `detectedAt DESC, id ASC` ordering. Required legacy incident fields and existing enums remain unchanged.

The enriched field is optional and nullable. When non-null, evidence must be strict version 1, maximum 16 KiB serialized, and match all field names, types, enum values, identifier/timestamp rules, and text limits in the authoritative Phase 3A contract. No unknown nested evidence is accepted. Malformed optional evidence may be discarded while valid incident identity and required legacy fields remain; invalid required incident or envelope fields must continue to fail using the established response handling.

Phase 3C must independently verify the upstream-wire contract, BFF safe browser projection, and browser schema. Do not equate BFF compatibility with transparent byte-for-byte forwarding: the BFF intentionally validates and projects optional evidence, strips malformed optional diagnostics and associated unsafe legacy text, and returns a strict browser-safe shape.

## Implementation map for combined verification

| Area                                | Dashboard path                                                              |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Shared incident schemas             | `src/features/api/notification-contracts.ts`                                |
| BFF resource mapping                | `api/_lib/dashboard-contracts.ts`                                           |
| BFF handler                         | `api/_lib/dashboard-gateway.ts`                                             |
| Safe incident projection            | `api/_lib/operational-incidents-projection.ts`                              |
| Incident presentation and links     | `src/features/api/OperationalIncidentHistory.tsx`                           |
| Incident presentation styles        | `src/features/api/operational-incidents.css`                                |
| Adapted synthetic fixtures          | `src/features/api/__fixtures__/phase-3a-operational-incidents.dashboard.ts` |
| Projection/contract coverage        | `api/_lib/operational-incidents-projection.test.ts`                         |
| Incident UI coverage                | `src/features/api/OperationalIncidentHistory.test.tsx`                      |
| BFF routing/authorization coverage  | `api/_lib/dashboard-operations-gateway.test.ts`                             |
| HTTP integration coverage, when run | `api/_lib/phase2f-http-integration.test.ts`                                 |

Confirm these paths against the final Phase 3B manifest before relying on them. Additional changed files must be explicitly justified in the final source inventory.

## Semantic invariants for Phase 3C

1. `evidenceConfidence` and `causeConfidence` are independent. A confirmed device observation does not alone confirm a root cause.
2. `observedFailure` and `fiscalOutcome` are separate facts. For an uncertain outcome, neither issuance nor non-issuance is established; do not imply a safe retry.
3. Result code 40 does not itself prove a customer PIN, VAT, HS code, item registration, concurrency, or other cause.
4. Attempt identity remains incident UUID plus `[documentType, requestId, attemptId]`; historical attempts remain distinct. A later success does not delete historical evidence or make the current request appear failed.
5. Reconciliation and writeback states are separate attempt-level facts. A confirmed receipt with failed writeback must not be described as an unissued receipt or lead to repeating physical fiscalization.
6. Delivery status is email-delivery state and stays separate from fiscal outcome.
7. A stuck-receipt incident is device-level unless authoritative document identity exists. Preserve separate episode identity and status; do not invent document/request links.
8. Incident evidence never creates a fiscalization, reconciliation, writeback, cancellation, or recovery prerequisite or permission. No auto-retry, reconciliation, writeback, or receipt clearing is introduced.

## Phase 3B scenario matrix

Status values describe the named evidence only. `PARTIAL` means some related behavior is covered but the complete requested scenario was not independently established. `NOT TESTED` means no direct evidence was found. This matrix is not a claim that the full Phase 3C combined run has occurred.

Path key: `P` = `api/_lib/operational-incidents-projection.test.ts`; `G` = `api/_lib/dashboard-operations-gateway.test.ts`; `I` = `api/_lib/phase2f-http-integration.test.ts`; `U` = `src/features/api/OperationalIncidentHistory.test.tsx`; `B` = `browser-incident-results.json` and `browser-incident-states/` in `/home/mcwachira/Projects/zohoarmco-verification/phase-3b/final-20261220T104800Z/`.

|   # | Scenario                                             | Result     | Evidence / limitation                                                                                                                                                                                             |
| --: | ---------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | Authoritative legacy fixture                         | PASS       | P `accepts authoritative legacy and enriched invoice and credit-note fixtures`; I `accepts legacy and enriched incidents over real loopback HTTP...`                                                              |
|   2 | Authoritative enriched fixture                       | PASS       | P first contract test; G `validates enriched incidents and projects malformed optional evidence before serialization`; I first HTTP test                                                                          |
|   3 | Missing optional diagnostic evidence                 | PASS       | P `preserves legacy absent evidence...`; I first HTTP test legacy case                                                                                                                                            |
|   4 | Null diagnostic evidence                             | PASS       | P `preserves legacy absent evidence and degrades null optional evidence...`                                                                                                                                       |
|   5 | Valid supported evidence version                     | PASS       | P first contract test; G enriched fixture case; I enriched case                                                                                                                                                   |
|   6 | Missing evidence version                             | PASS       | P parameterized `degrades %s while retaining valid required incident identity`                                                                                                                                    |
|   7 | JSON-null evidence version                           | PARTIAL    | P verifies whole evidence `null`, not an object with `version: null`                                                                                                                                              |
|   8 | Unsupported evidence version                         | PASS       | P parameterized unsupported version 2                                                                                                                                                                             |
|   9 | Invalid evidence version type                        | PARTIAL    | P rejects string version; `null` and numeric `version` properties are not separately asserted                                                                                                                     |
|  10 | Malformed nested evidence                            | PASS       | P exact malformed fixture and unknown nested evidence checks; G malformed projection; I malformed bytes                                                                                                           |
|  11 | Invalid required incident field                      | PASS       | P required incident rejection; I invalid identity returns 502                                                                                                                                                     |
|  12 | Unknown optional field                               | PASS       | P strict unknown evidence field and top-level envelope checks                                                                                                                                                     |
|  13 | Existing incident identity                           | PASS       | P malformed optional evidence retains `id`/document request ID; I same response boundary                                                                                                                          |
|  14 | Existing status vocabulary                           | PARTIAL    | P exercises valid open/resolved fixtures; invalid status literals are not directly exercised                                                                                                                      |
|  15 | Existing response envelope                           | PASS       | P strict envelope check; G and I exercise page response shape                                                                                                                                                     |
|  16 | Existing pagination                                  | PARTIAL    | G checks page/pageSize forwarding and bounds; exact Middleware ordering is contract-documented, not independently tested here                                                                                     |
|  17 | Invoice failure incident                             | PASS       | P authoritative enriched invoice; U invoice attempt fixture; I enriched invoice over HTTP                                                                                                                         |
|  18 | Credit-note failure incident                         | PASS       | P authoritative credit-note fixture; U credit-note failure; I enriched credit-note fixture                                                                                                                        |
|  19 | Uncertain invoice outcome                            | PASS       | P uncertainty state; U `shows attempt evidence...uncertain fiscal outcome...`; I enriched fixture route                                                                                                           |
|  20 | Uncertain credit-note outcome                        | PARTIAL    | P parses authoritative uncertain credit-note fixture; U does not render that exact uncertain credit-note fixture                                                                                                  |
|  21 | Confirmed observed failure                           | PASS       | P enriched invoice fixture; U renders fiscalization attempt failure                                                                                                                                               |
|  22 | Suspected cause                                      | PARTIAL    | Enum/schema accepts confidence vocabulary, but the UI test does not assert the `SUSPECTED` display case                                                                                                           |
|  23 | Unknown cause                                        | PASS       | U uncertainty test asserts an `Unknown` confidence value and separate confidence labels                                                                                                                           |
|  24 | Independent evidence confidence                      | PASS       | P `keeps the two confidence fields independent`; U confidence labels test                                                                                                                                         |
|  25 | Historical failed attempt followed by success        | PASS       | P `preserves historical attempt and independent receipt-episode identities` asserts earlier incident and later null incident IDs                                                                                  |
|  26 | Successful attempt does not inherit failure evidence | PASS       | P historical attempt fixture asserts current request is Succeeded and later attempt incident ID is null                                                                                                           |
|  27 | Confirmed receipt with failed writeback              | PARTIAL    | P writeback-only fixture says confirmed/failed/no incident; U constructs confirmed outcome plus failed writeback and keeps delivery separate, but no receipt ID fixture is rendered                               |
|  28 | Reconciliation-required presentation                 | PARTIAL    | U maps state labels, but no assertion specifically renders `required`                                                                                                                                             |
|  29 | No fabricated fiscal receipt                         | PARTIAL    | No UI receipt ID is synthesized; no dedicated negative assertion for fabricated receipt identifiers was found                                                                                                     |
|  30 | No fabricated non-issuance                           | PASS       | P and U uncertainty checks require issuance/non-issuance to remain unestablished                                                                                                                                  |
|  31 | No fabricated “receipt not issued” claim             | PASS       | U uncertainty test asserts the uncertainty wording and guidance; no negative claim is rendered                                                                                                                    |
|  32 | Ambiguous device rejection remains ambiguous         | PARTIAL    | U asserts no PIN/VAT/HS diagnosis for the uncertain fixture; no dedicated result-code-40 rendered fixture test                                                                                                    |
|  33 | Stuck-receipt fixture                                | PASS       | P legacy device-level fixture; U stuck receipt display; I enriched/history response cases                                                                                                                         |
|  34 | Resolved receipt incident                            | PASS       | P resolved receipt fixture and status                                                                                                                                                                             |
|  35 | Historical incident                                  | PASS       | P null/absent history evidence; U evidence-unavailable presentation                                                                                                                                               |
|  36 | Separate later receipt episode                       | PASS       | P asserts separate episode IDs and resolved/open states                                                                                                                                                           |
|  37 | Device-level incident without document identity      | PASS       | P asserts no document association; U asserts no links for stuck receipt                                                                                                                                           |
|  38 | No fabricated execution ownership                    | PARTIAL    | Phase 5 dependency document defers unknown ownership; Dashboard has no ownership field to verify at runtime                                                                                                       |
|  39 | No physical runtime observation claim                | PASS       | Phase 5 dependency documentation explicitly states the observer/worker is not connected and production detection is not established                                                                               |
|  40 | No automatic receipt clearing                        | PASS       | Incident UI is read-only; U exposes navigation links/read refresh, no device command or clear action                                                                                                              |
|  41 | Invoice request navigation                           | PASS       | U asserts `/requests?kind=invoice&id=request-fixture-1`                                                                                                                                                           |
|  42 | Credit-note request navigation                       | PASS       | U asserts `/requests?kind=credit_note&id=request-cn-fixture-1`                                                                                                                                                    |
|  43 | Operational log navigation                           | PASS       | U asserts invoice log link includes `logRequestId`                                                                                                                                                                |
|  44 | Source document navigation                           | PARTIAL    | U asserts the invoice Zoho Books link; credit-note source link destination is not separately asserted                                                                                                             |
|  45 | Missing identity does not create a false link        | PASS       | U stuck-receipt test checks no links; P ensures no document association for device episodes                                                                                                                       |
|  46 | Administrator permissions                            | PARTIAL    | Existing signed-in/read-role boundary is exercised generally; no incident-specific admin role matrix result recorded                                                                                              |
|  47 | Operator permissions                                 | PARTIAL    | Existing signed-in/read-role boundary is exercised generally; no incident-specific operator role matrix result recorded                                                                                           |
|  48 | Viewer permissions                                   | PARTIAL    | Notification access is gated by `allowApiRead`; no separate incident viewer role matrix result recorded                                                                                                           |
|  49 | Existing reconciliation eligibility                  | PARTIAL    | Full suite passed and incident UI adds no recovery controls; no new incident-specific eligibility assertion recorded                                                                                              |
|  50 | Existing writeback eligibility                       | PARTIAL    | Full suite passed and incident UI adds no recovery controls; no new incident-specific eligibility assertion recorded                                                                                              |
|  51 | Existing receipt cancellation controls               | PARTIAL    | Incident UI has no cancellation control; pre-existing device cancellation behavior is outside focused incident tests                                                                                              |
|  52 | No new fiscalization blocker                         | PASS       | Incident UI is read-only and source review found no incident-driven eligibility/action path; no new action was added                                                                                              |
|  53 | Actual local HTTP legacy response                    | PASS       | I `accepts legacy and enriched incidents over real loopback HTTP...`; 9/9 HTTP suite result                                                                                                                       |
|  54 | Actual local HTTP enriched response                  | PASS       | I first test; G enriched projection test                                                                                                                                                                          |
|  55 | Actual local HTTP malformed optional evidence        | PASS       | I first test captures sanitized bytes for malformed evidence                                                                                                                                                      |
|  56 | Actual local HTTP invalid required response          | PASS       | I first test expects 502 and `UPSTREAM_CONTRACT_ERROR`                                                                                                                                                            |
|  57 | Existing upstream error behavior                     | PARTIAL    | U verifies an incident read error presentation; exact upstream error matrix is not fully repeated for this resource                                                                                               |
|  58 | Existing authentication failure behavior             | PARTIAL    | Existing BFF authentication suite passed as part of full suite; no incident-only unauthenticated HTTP scenario listed in the focused 9-test evidence                                                              |
|  59 | Existing authorization failure behavior              | PARTIAL    | Existing BFF authorization suite passed as part of full suite; no incident-only role matrix listed in focused evidence                                                                                            |
|  60 | Familiar synthetic credential exclusion              | PASS       | G and I test protected token and sensitive sentinel values before browser serialization                                                                                                                           |
|  61 | Unfamiliar synthetic credential exclusion            | PASS       | P/G/I use unfamiliar opaque sentinels and assert absence from projected/serialized values                                                                                                                         |
|  62 | Raw technical payload exclusion                      | PASS       | P rejects/omits unknown nested evidence and checks sentinel absence; I checks serialized response bytes                                                                                                           |
|  63 | Safe explanation and guidance                        | PASS       | U uncertainty test renders authoritative explanation/guidance; P checks retained contract evidence                                                                                                                |
|  64 | Browser validation preserved                         | PASS       | I runs loopback BFF plus Chromium/browser parsing for incident responses                                                                                                                                          |
|  65 | Initial loading                                      | NOT TESTED | U contains loading state, but no specific assertion or browser capture records the initial pending state                                                                                                          |
|  66 | Background refresh                                   | NOT TESTED | Incident query intentionally has no periodic/focus refresh; no background-refresh behavior is claimed                                                                                                             |
|  67 | Empty state                                          | PASS       | U `handles disabled history independently...` asserts empty response text                                                                                                                                         |
|  68 | Error state                                          | PASS       | U read error test asserts an alert and subsequent refresh                                                                                                                                                         |
|  69 | Legacy evidence-unavailable state                    | PASS       | U `keeps incident identity and status when optional evidence is unavailable`                                                                                                                                      |
|  70 | Light theme                                          | PASS       | B contains eight light-theme widths, no page overflow                                                                                                                                                             |
|  71 | Dark theme                                           | PASS       | B contains eight dark-theme widths, no page overflow                                                                                                                                                              |
|  72 | Mobile layout                                        | PASS       | B 360px and 390px in both themes, scrollWidth equals viewport width                                                                                                                                               |
|  73 | Tablet layout                                        | PASS       | B 768px in both themes, scrollWidth equals viewport width                                                                                                                                                         |
|  74 | Desktop layout                                       | PASS       | B 1024, 1280, 1440, 1920, and 2560px in both themes                                                                                                                                                               |
|  75 | Long identifiers and long text                       | NOT TESTED | No dedicated extreme-length UI/browser fixture result is recorded                                                                                                                                                 |
|  76 | Keyboard navigation                                  | PASS       | I actual Chromium integration test verifies Enter closes and Space reopens a native incident disclosure                                                                                                           |
|  77 | Focus visibility and restoration                     | PARTIAL    | I verifies Escape focus restoration to the Notifications trigger; no separate focus-visibility audit is recorded                                                                                                  |
|  78 | Accessible status communication                      | PARTIAL    | Semantic dialog/heading/details and role states exist; browser Axe had four incomplete contrast nodes and no manual screen-reader review record                                                                   |
|  79 | Hallmark rendered verification                       | PASS       | Coordinator-reported render: 5 screenshots, zero findings; screenshots under `hallmark-render/` in the persistent run directory                                                                                   |
|  80 | Axe and manual accessibility verification            | PASS       | B: zero Axe violations; four incomplete color-contrast checks were manually measured on opaque surfaces; `--text` 15.75:1/15.19:1, `--muted` 7.87:1/9.72:1, `--green` 6.10:1/8.41:1 (light/dark), all above 4.5:1 |

The matrix demonstrates that the integration and core contract path passed while several specific UX, permissions, and semantic edge cases remain partial or untested. Phase 3C must either add direct evidence or retain the status; do not convert the entire matrix to PASS based solely on the full-suite count.

## Rollback and release order

Phase 3B must provide a verified current-state checkpoint and per-file before/after hashes/modes. Phase 3C should verify manifest integrity and retain the rollback instructions; it must not execute a rollback over the active working tree.

Required release ordering remains:

1. Phase 3A conditional development closeout.
2. Phase 3B Dashboard acceptance of both legacy and enriched fixtures.
3. Phase 3C combined offline verification.
4. Separately approved Dashboard deployment, followed by legacy Middleware compatibility verification.
5. Separately approved enriched Middleware activation.
6. Separately authorized combined cross-system verification.

No feature flag, protocol header, or activation shortcut is authorized by this handoff. If rollback is needed after Middleware is emitting enriched responses, revert enriched Middleware first while Dashboard continues to accept the legacy form. Do not drop persisted evidence or receipt-state data.

## Gates that remain deferred

### Phase 3A database and runtime gates

Phase 3C must not mark the following passed without the required isolated Middleware evidence: PostgreSQL repository integration and repeat run; late-commit, transaction, and concurrency behavior; durable receipt lifecycle integration; historical writeback migration and database-backed eligibility; physical-call-count verification; JSONB CHECK constraint behavior; receipt-observation foreign-key lifecycle; isolated Prisma migration-runner verification; actual running-process database identity; and worker runtime state.

### Phase 4 email

Email delivery, recipient configuration and preferences, notification activation, backlog prevention, and delivery behavior remain separate. The handoff must retain the delivery ledger, deduplication, bounded retries/incident isolation specified by the relevant owner contract, historical backlog prevention, and safe structured email evidence. Do not implement these as part of Phase 3C.

### Phase 5 physical coordination

Cross-process physical execution ownership, safe passive receipt observation, freshness, active-execution suppression, durable episode integration, and physical runtime verification remain deferred. The Dashboard must not poll or issue device commands to compensate. Unknown execution ownership defers positive receipt qualification. Synthetic stuck-receipt fixtures are not proof of production detection.

### Other production release gates

Retain arbitrary free-text privacy limitations, including the unverified provenance and unfamiliar-secret exposure risk of legacy `delivery.error`; the Gateway/BFF timeout race; unknown production response-size limits; production runtime configuration; production rollback preparation; and all separately authorized production release activities. No production approval is implied.

## Remaining Phase 3B closeout record

Before Phase 3B is declared complete, the coordinator must append or link the following from the persistent evidence directory:

- Specialist roster, findings, and independent reviewer disposition.
- Handoff and authoritative fixture SHA-256 verification output.
- Checkpoint archive path/hash and extracted-file verification.
- Exact modified-file inventory with before/after hashes and modes, plus rollback instructions.
- Package and lockfile integrity output.
- Protected behavior and no-new-fiscalization-blocker review.
- The exact Hallmark/Axe command lines and captured outputs/screenshots.
- Actual local HTTP response evidence and the copied synthetic-browser result artifact.
- Any final updated scenario dispositions from additional executed evidence; do not upgrade current PARTIAL/NOT TESTED rows without direct evidence.
- No Windows/server, production DB/API, physical device, Middleware/Gateway modification, deployment, commit, or push confirmation.

Phase 3C remains a separate activity. This handoff does not start it.
