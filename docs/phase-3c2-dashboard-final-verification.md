# Phase 3C.2 Dashboard Final Verification

**Run:** 2026-12-20, personal Linux workstation, Node.js 22.24.0 via mise.  
**Evidence:** `/home/mcwachira/Projects/zohoarmco-verification/phase-3c2/final-20261220T153000Z/`

## Decision

The Dashboard contract, BFF/browser integration, incident presentation, initial loading, role read access, privacy projection, and offline regressions were verified. No application behavior defect was reproduced, and no application implementation source was changed in this closeout. The closeout addendum retains PARTIAL status for rows 29, 49–51 (direct incident-present/absent recovery-eligibility comparison), row 59 (forbidden signed role over an actual HTTP socket), and row 78 (actual screen-reader interaction unavailable). These are explicit review items; row 57’s separate legacy `delivery.error` free-text provenance remains a production privacy gate. Phase 3C.2 must not be treated as unconditional production approval.

## Evidence integrity and baseline

The six Phase 3C.1 payloads were checked against the independently supplied Windows closeout hashes. All six matched. The untouched source manifest has SHA-256 `ce03a288ad67f743b8fb719ab73cc45bbbe7055322d65034343fb329fdd26d3e`; its BOM and appended size fields make it incompatible with `sha256sum -c`. The Windows report’s stated `0FBA8B6B81F947F6BE8DF1F08807580ADB93499AA1488F9204A2F4F3D889DD8C` is not the observed manifest hash. A normalized manifest was created outside the repository and verified with `sha256sum -c`. Phase 3A payload hashes also match their transfer manifest and supplied values. No transferred file was modified.

The repository was already extensively modified. Baseline branch was `main`, HEAD `f67c34b9fddf2cef8f3ec3854ed12e434159756c`. All owner changes were preserved. Installed tool versions: Node 22.24.0 (mise), pnpm 12.16.1, TypeScript 5.9.3, React 19.3.1, Vite 8.3.6, Zod 4.6.7. `package.json` SHA-256 remains `1216f875ceff030c6a26292c496222dbaffe98ff731f6bf8c4c3570490bc7413`; `pnpm-lock.yaml` remains `ace2bf6a11bce697e486e278315961733b4422b35fdebd30c0e3940b75b602b4`.

A current-state checkpoint was created outside the repository at the evidence path’s `checkpoint/working-tree-source.tar`; its SHA-256 is `c12d375d36ff2bd93ac8401e0e1c793b45bf3638f59a99d08914a5b186590a91`. The extracted 313-file checkpoint was independently enumerated and recorded in SHA-256 and file-mode/size manifests; representative source and package files were also compared. A provisional archive was discarded after its filename scan found `.env`; no environment file contents were read or included in the safe replacement. No production credentials were included.

## Outstanding scenario reconciliation

The preserved Phase 3B 80-row table has 23 PARTIAL rows, including row 44, and three NOT TESTED rows, for 26 outstanding scenarios. The Phase 3C.1 summary omitted row 44 while reporting 22 PARTIAL/25 total; an earlier prose count said 21/24. The matrix table is the controlling historical evidence. The full 80-row addendum is preserved in the evidence directory; it leaves rows 29, 49–51, 59, and 78 PARTIAL with reasons and records new evidence per resolved row.

Current targeted PASS evidence covers optional `version: null` and numeric version rejection, unknown status rejection, preservation of upstream item ordering, uncertain credit-note display, separate evidence/cause confidence, ambiguous result code 40, reconciliation-required display, credit-note source link, signed administrator/operator/viewer reads, unauthenticated rejection, upstream error/timeout/unavailable mapping, actual initial loading, long-content mobile containment, and focus-visible geometry. The Dashboard preserves Middleware ordering; it does not sort the response. No incident polling was introduced; existing no-focus-refetch behavior was tested.

## Contract, BFF, browser and privacy

The exact Phase 3A and Phase 3C.1 contracts and fixtures remain authoritative. Absent and explicitly null `diagnosticEvidence` both retain legacy incident identity and safely fall back. Valid enriched evidence is field-projected. Malformed optional evidence is discarded without turning a valid incident into an empty successful response. Invalid required identity/envelope data retains the established BFF contract error. Unsupported version/status and unexpected nested evidence remain rejected. The transferred Gateway result remains historical evidence from an isolated copy, not a Linux rerun of the installed Gateway.

Actual loopback HTTP plus Chromium tests cover legacy/enriched data, explicit-null projection, malformed optional evidence, invalid required responses, sentinel exclusion, role reads, unauthenticated response, upstream 400/401/403/500 mapping, 502 unavailable, and 504 timeout. Browser network response bytes were captured and checked. Synthetic sentinels were used only. Browser loading/error, long identifiers and diagnostic prose, accessibility-tree content, focus visibility, and no focus-triggered request were exercised. No actual screen reader was available; CDP accessibility-tree inspection is not represented as screen-reader testing.

Legacy arbitrary `delivery.error` text has unspecified provenance and remains a production privacy gate. No claim of universal secret detection is made. Phase 4 email and Phase 5 device observation/ownership remain deferred.

## Fiscalization, authorization and recovery

Invoice and credit-note incident presentation preserves uncertainty, separates evidence confidence from cause confidence, leaves result code 40 ambiguous, and distinguishes reconciliation/writeback from physical outcome. The incident UI adds no mutation controls, retry, acknowledgement, cancellation, or new execution dependency. Signed synthetic admin/operator/viewer reads passed; missing session was 401 and unknown/non-allowlisted roles were rejected at the actual BFF handler boundary. The incident UI is observational and no app source changes were made.

Rows 49–51 are intentionally not promoted to PASS: there is no direct same-document with/without-incident action-eligibility comparison for reconciliation, writeback, or receipt cancellation. Existing full-suite action/recovery tests pass and source review found no incident dependency, but the extra comparison remains an evidence gap. Row 59 lacks a forbidden signed-role case on the socket path (handler-level 401/403 checks pass). Those qualifications do not authorize any production change.

## UX and accessibility

Controlled Chromium requests confirmed the initial loading indicator remains until success/failure. A bounded 127-character ID and 500-character diagnostic string stayed within the 360px layout and remained available in the accessibility tree. A keyboard focus-visible outline and bounds were measured for the exercised trigger at 360px light theme; Escape focus restoration is covered by the existing browser test. This is not a universal audit of every control/theme.

Hallmark static command scanned 58 files: zero findings. Render command produced five screenshots at 1280×800, 1440×900, 1920×1080, 1440 full page, and 375px full page; zero hard failures, zero REFLEX findings, zero warnings; exit 0. The newly saved Axe run reported zero violations and one incomplete color-contrast group across four notification text nodes. The existing manual measurements for the same opaque notification surface remain above 4.5:1 (`--text` 15.75:1/15.19:1, `--muted` 7.87:1/9.72:1, `--green` 6.10:1/8.41:1 for light/dark); no relevant color token was changed. Existing 360–2560 responsive evidence and current mobile long-content check passed. Actual screen-reader interaction was unavailable; row 78 remains PARTIAL.

## Regression commands and results

```bash
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium PHASE3C2_EVIDENCE_DIR=/home/mcwachira/Projects/zohoarmco-verification/phase-3c2/final-20261220T153000Z/full-browser mise exec node@22.24.0 -- pnpm exec vitest run --config vitest.config.ts --configLoader native --maxWorkers=2 --reporter=dot
mise exec node@22.24.0 -- pnpm typecheck
mise exec node@22.24.0 -- pnpm lint
mise exec node@22.24.0 -- pnpm exec prettier --check api/_lib/operational-incidents-projection.test.ts api/_lib/dashboard-operations-gateway.test.ts api/_lib/dashboard-bff-security.test.ts api/_lib/phase2f-http-integration.test.ts src/features/api/OperationalIncidentHistory.test.tsx
VITE_DATA_MODE=api VITE_AUTH_MODE=development-mock mise exec node@22.24.0 -- pnpm build
HALLMARK_PUPPETEER=/home/mcwachira/.local/share/zohoarmco-verification/hallmark CHROME_PATH=/usr/bin/chromium mise exec node@22.24.0 -- node scripts/verify-dashboard-browser.mjs
```

The full suite passed 49 files, 1,121 tests; one file/eight tests remained skipped, unchanged from baseline. Focused integration passed 5 files/137 tests. TypeScript, lint, targeted Prettier, build, browser harness, Hallmark static and render passed. Build retains the existing >500 kB chunk warning. The synthetic browser harness result and raw run are in the evidence directory. One pre-remediation full run had a single `/device` refresh assertion failure; the exact test passed ten isolated repeats and the final full suite, so root cause was not established. No polling, timeout, retry, or assertion was changed.

## Changes, rollback and deferred gates

Phase 3C.2 application implementation diff: **none**. Five existing test files received additive assertions; no assertions were removed or weakened:

- `api/_lib/operational-incidents-projection.test.ts`
- `api/_lib/dashboard-operations-gateway.test.ts`
- `api/_lib/dashboard-bff-security.test.ts`
- `api/_lib/phase2f-http-integration.test.ts`
- `src/features/api/OperationalIncidentHistory.test.tsx`

Three repository documents were added: this report, `docs/phase-3c3-consolidated-development-closeout-handoff.md`, and `docs/phase-3-phase-4-operational-email-dependency-handoff.md`. The Hallmark render command also updated the generated ignored screenshot `.hallmark/shots/127.0.0.1-5188-375.png`; its exact before-image is in the verified checkpoint and the rollback manifest records both hashes and modes. All other render screenshots are preserved under `hallmark-render/` outside the repository. Package and lockfile are unchanged.

Exact hashes/modes and rollback instructions are in `phase-3c2-rollback-manifest.json`. The physical handoff package is at `phase3c3-closeout-transfer-package/`; its standard manifest verifies all eight payload files. The manifest’s own SHA-256 is recorded separately in `transfer-manifest-own-hash.txt`.

Retained gates include rows 49–51/59/78 as described; arbitrary legacy error-text provenance; Phase 3A PostgreSQL integration/concurrency/late commit/durable episode/writeback/database constraint/FK/migration-runner checks; running-process database identity and worker runtime; Gateway/BFF timeout race; unknown production response maximum/configuration; Phase 5 cross-process execution ownership and physical observation; rollback/deployment approval. Phase 4 email was not implemented. No production release approval is granted.
