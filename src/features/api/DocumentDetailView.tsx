import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { ZohoBooksLink } from './ZohoBooksLink'
import type { DocumentDetail, DocumentKind } from './document-contracts'
import {
  documentAmount,
  documentDate,
  documentNumber,
  zohoId,
  type ProvisionalDocument,
} from './document-provisional'
import { ReceiptReconciliation } from './ReceiptReconciliation'
import { resolveReceiptReconciliation, safeVerificationUrl } from './reconciliation-contracts'
import type { WritebackOperation } from './operation-contracts'
import { FailureDiagnostic } from './FailureDiagnostic'
import type { DashboardFiscalizationRequestSupplement } from './queries'
import { fiscalizationStatusPresentation } from './fiscalization-status-presentation'
import { documentRoutePath } from './document-routes'

export function DocumentStatus({
  value,
  source,
}: {
  value: string | null | undefined
  source: 'zoho' | 'fiscal' | 'writeback'
}) {
  // Preserve source status verbatim. No provisional status is assigned success,
  // failure or device-execution semantics; the color identifies its source.
  return value ? (
    <span className={`badge document-status-${source}`}>{value}</span>
  ) : (
    <span className="document-unavailable">Unavailable</span>
  )
}

/** Reuse the source relationship in registers and detail; reference text is not an ID. */
export function RelatedInvoice({ document }: { document: ProvisionalDocument }) {
  const linkedInvoices = document.invoices_credited?.map((invoice) => ({
    invoice_id: invoice.invoice_id,
    invoice_number: invoice.invoice_number,
    amount: invoice.credited_amount,
  }))
  const references = (document.invoices?.length ? document.invoices : linkedInvoices)?.filter(
    (invoice) => zohoId(invoice, 'invoice') || invoice.invoice_number,
  )
  const directReference =
    document.invoice_id != null || document.invoice_number
      ? { invoice_id: document.invoice_id, invoice_number: document.invoice_number }
      : document
  const invoices = references?.length ? references : [directReference]
  return (
    <>
      {invoices.map((invoice, index) => {
        const id = zohoId(invoice, 'invoice')
        const appliedAmount = 'amount' in invoice ? invoice.amount : undefined
        return (
          <div key={index}>
            {id ? (
              <Link
                className="document-number"
                to={documentRoutePath('invoice', id) ?? '/invoices'}
              >
                {invoice.invoice_number || id}
              </Link>
            ) : (
              invoice.invoice_number || '—'
            )}
            {appliedAmount != null && (
              <small className="document-line-description">
                Applied amount: {documentAmount(appliedAmount)}
              </small>
            )}
          </div>
        )
      })}
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {children === null || children === undefined || children === '' ? (
          <span className="document-unavailable" title="Unavailable" aria-label="Unavailable">
            {'—'}
          </span>
        ) : (
          children
        )}
      </dd>
    </div>
  )
}

function attemptStageLabel(stage: string | null | undefined) {
  switch (stage) {
    case 'CREDIT_NOTE_OUTCOME_UNCERTAIN':
      return 'Credit-note outcome uncertain'
    case 'CREDIT_NOTE_REJECTED_BEFORE_OPEN':
      return 'Credit note rejected before receipt opening'
    case 'CREDIT_NOTE_LINE':
      return 'Credit-note line processing'
    case 'device':
      return 'Device'
    default:
      return stage
  }
}

function attemptNumber(value: string | number | undefined) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : -1
  if (typeof value === 'string' && /^\d{1,4}$/.test(value)) return Number(value)
  return -1
}

type SafeAttemptEvidence = {
  command?: string | null
  commandName?: string | number | boolean | null
  status?: string | null
  outcome?: string | number | boolean | null
  stage?: string | null
  errorCategory?: string | null
  errorCode?: string | number | boolean | null
  errorMessage?: string | number | boolean | null
  errorDetails?: string | number | boolean | null
  resultCode?: string | number | boolean | null
  httpStatus?: string | number | boolean | null
  STE1?: string | number | boolean | null
  STE2?: string | number | boolean | null
  FPLibErrorCode?: string | number | boolean | null
  arguments?: Record<string, string | number | boolean | null>
  error?: string | Record<string, string | number | boolean | null>
}

type SafeAttemptRow = {
  attemptNumber?: number | string
  status?: string | null
  outcome?: string | null
  stage?: string | null
  startedAt?: string
  completedAt?: string | null
  errorCategory?: string | null
  errorCode?: string | null
  errorDetails?: string | null
  errorMessage?: string | null
  commandSequence?: Array<{ command?: string }>
  deviceEvidence?: SafeAttemptEvidence[]
}

function displayScalar(value: unknown): string | undefined {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : undefined
}

function deviceEvidenceValue(evidence: SafeAttemptEvidence, label: string): string | undefined {
  const args = evidence.arguments ?? {}
  const nestedError = typeof evidence.error === 'object' && evidence.error ? evidence.error : {}
  const field = (value: unknown) => displayScalar(value)
  switch (label) {
    case 'Command':
      return field(evidence.commandName) ?? evidence.command ?? undefined
    case 'Outcome':
      return field(evidence.outcome) ?? evidence.status ?? undefined
    case 'Stage':
      return evidence.stage ?? undefined
    case 'Product':
      return (
        field(args.NamePLU) ??
        field(args.itemName) ??
        field(args.name) ??
        field(args.SKU) ??
        field(args.sku)
      )
    case 'Line':
      return (
        field(args.LineNumber) ?? field(args.lineNumber) ?? field(evidence.arguments?.lineNumber)
      )
    case 'Quantity':
      return field(args.Quantity) ?? field(args.quantity)
    case 'Price':
      return field(args.Price) ?? field(args.price)
    case 'Unit':
      return field(args.MeasureUnit) ?? field(args.measureUnit) ?? field(args.unit)
    case 'VAT class':
      return field(args.OptionVATClass) ?? field(args.vatClass)
    case 'VAT rate':
      return field(args.VATGrRate) ?? field(args.vatRate)
    case 'HTTP status':
      return field(evidence.httpStatus) ?? field(nestedError.httpStatus)
    case 'Result code':
      return (
        field(evidence.resultCode) ??
        field(nestedError.resultCode) ??
        field(nestedError.parsedDeviceResultCode)
      )
    case 'STE1':
      return field(evidence.STE1) ?? field(nestedError.STE1) ?? field(nestedError.ste1)
    case 'STE2':
      return field(evidence.STE2) ?? field(nestedError.STE2) ?? field(nestedError.ste2)
    case 'FPLibErrorCode':
      return field(evidence.FPLibErrorCode) ?? field(nestedError.FPLibErrorCode)
    case 'Error category':
      return evidence.errorCategory ?? field(nestedError.errorCategory)
    case 'Recorded error':
      return (
        field(evidence.errorMessage) ??
        field(evidence.errorDetails) ??
        (typeof evidence.error === 'string' ? evidence.error : undefined) ??
        field(nestedError.errorMessage) ??
        field(nestedError.message)
      )
    default:
      return undefined
  }
}

function DeviceEvidenceDetails({ events }: { events: readonly SafeAttemptEvidence[] }) {
  return (
    <ol className="document-device-evidence">
      {events.map((event, index) => {
        const command =
          displayScalar(event.commandName) ?? event.command ?? `Device command ${index + 1}`
        const labels = [
          'Outcome',
          'Stage',
          'Product',
          'Line',
          'Quantity',
          'Unit',
          'Price',
          'VAT class',
          'VAT rate',
          'HTTP status',
          'Result code',
          'STE1',
          'STE2',
          'FPLibErrorCode',
          'Error category',
          'Recorded error',
        ]
        const values = labels
          .map((label) => [label, deviceEvidenceValue(event, label)] as const)
          .filter((entry): entry is readonly [string, string] => Boolean(entry[1]))
        return (
          <li key={`${command}-${index}`}>
            <strong>{command}</strong>
            {values.length > 0 && (
              <dl className="document-device-evidence__fields">
                {values.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function DocumentDetailView({
  data,
  kind,
  writebackOperation,
  fiscalizationRequestSupplement,
  showBooksLink = true,
}: {
  data: DocumentDetail
  kind: DocumentKind
  writebackOperation?: WritebackOperation
  fiscalizationRequestSupplement?: DashboardFiscalizationRequestSupplement
  showBooksLink?: boolean
}) {
  const doc = data.document
  const fiscal = data.fiscalizationRequest
  const supplementalRequest =
    fiscalizationRequestSupplement?.status === 'available'
      ? fiscalizationRequestSupplement.request
      : null
  const address = doc.billing_address
  const attempts = fiscal?.attempts ?? []
  const requestAttempts = (supplementalRequest?.attempts ?? []) as unknown as SafeAttemptRow[]
  const documentAttemptRows = attempts as unknown as SafeAttemptRow[]
  const matchedSupplementalAttempts = new Set<number>()
  const executionHistory = documentAttemptRows.map((documentAttempt) => {
    const currentNumber = attemptNumber(documentAttempt.attemptNumber)
    const requestIndex = requestAttempts.findIndex(
      (requestAttempt, index) =>
        !matchedSupplementalAttempts.has(index) &&
        currentNumber >= 0 &&
        attemptNumber(requestAttempt.attemptNumber) === currentNumber,
    )
    if (requestIndex < 0) return documentAttempt
    matchedSupplementalAttempts.add(requestIndex)
    const requestAttempt = requestAttempts[requestIndex]!
    return {
      ...documentAttempt,
      ...requestAttempt,
      deviceEvidence: requestAttempt.deviceEvidence ?? documentAttempt.deviceEvidence,
      commandSequence: documentAttempt.commandSequence ?? requestAttempt.commandSequence,
    }
  })
  requestAttempts.forEach((requestAttempt, index) => {
    if (!matchedSupplementalAttempts.has(index)) executionHistory.push(requestAttempt)
  })
  const latestAttempt = [...executionHistory].sort(
    (left, right) => attemptNumber(right.attemptNumber) - attemptNumber(left.attemptNumber),
  )[0]
  const latestError = latestAttempt?.errorDetails ?? latestAttempt?.errorMessage
  const recordedError = fiscal?.errorDetails ?? latestError
  const receiptConfirmed =
    fiscal?.receiptConfirmed === true ||
    (fiscal?.status === 'Succeeded' && Boolean(fiscal.cuReceiptNumber && fiscal.kraQrUrl))
  const fiscalState = fiscal?.executionStatus ?? fiscal?.status
  const effectiveState = supplementalRequest?.fiscalizationStatus ?? fiscalState
  const effectiveErrorCode = supplementalRequest?.lastError?.code ?? fiscal?.errorCategory
  const effectiveMessage =
    supplementalRequest?.lastError?.message ?? recordedError ?? fiscal?.outcomeUnknownReason
  const effectiveDiagnostic = supplementalRequest?.failureDiagnostic
  const statusPresentation = fiscalizationStatusPresentation({
    status: effectiveState,
    attemptCount: supplementalRequest?.attemptCount ?? fiscal?.attemptCount,
    hasAttemptHistory: Boolean(supplementalRequest?.attempts.length || attempts.length),
    errorCode: effectiveErrorCode,
    hasFailureEvidence: Boolean(
      effectiveDiagnostic || effectiveMessage || fiscal?.errorCategory || fiscal?.errorDetails,
    ),
    receiptConfirmed: supplementalRequest?.confirmedReceiptEvidence === true || receiptConfirmed,
    transmissionStatus: supplementalRequest?.transmissionStatus ?? fiscal?.kraTransmissionStatus,
    reconciliationStatus: supplementalRequest?.reconciliationStatus ?? fiscal?.reconciliationStatus,
    writebackStatus: supplementalRequest?.writebackStatus ?? fiscal?.writebackStatus,
  })
  const isPreExecutionBlocked = statusPresentation.classification === 'blocked'
  const isFailed = statusPresentation.classification === 'failed'
  const isOutcomeUnknown = statusPresentation.classification === 'outcome_unknown'
  const isPending = statusPresentation.classification === 'pending'
  const isSucceeded = statusPresentation.classification === 'succeeded'
  const currentDiagnostic =
    statusPresentation.classification === 'succeeded' ? undefined : effectiveDiagnostic
  const writebackOnlyFailure = statusPresentation.classification === 'writeback_failed'
  const currentFailureEvidence = Boolean(
    currentDiagnostic ||
    effectiveMessage ||
    fiscal?.errorCategory ||
    fiscal?.errorDetails ||
    fiscal?.outcomeUnknownReason,
  )
  const showRecordedErrors =
    writebackOnlyFailure ||
    isPreExecutionBlocked ||
    isFailed ||
    isOutcomeUnknown ||
    fiscal?.status === 'RECONCILIATION_REQUIRED' ||
    (isPending && currentFailureEvidence)
  const failureReasons = showRecordedErrors
    ? [
        fiscal?.errorCategory,
        fiscal?.errorDetails,
        fiscal?.outcomeUnknownReason,
        ...(fiscal?.attempts ?? []).flatMap((attempt) => {
          const outcome = attempt.outcome ?? attempt.status
          if (outcome?.toLowerCase() !== 'failed' && outcome?.toLowerCase() !== 'outcome_unknown')
            return []
          return [
            attempt.errorCategory,
            attempt.errorCode,
            attempt.errorDetails,
            attempt.errorMessage,
          ]
        }),
      ].filter(
        (reason, index, all): reason is string => Boolean(reason) && all.indexOf(reason) === index,
      )
    : []
  const requestDiagnosticText = currentDiagnostic
    ? [currentDiagnostic.summary, currentDiagnostic.observedFailure, currentDiagnostic.explanation]
    : []
  const requestMessageDuplicated = Boolean(
    effectiveMessage &&
    requestDiagnosticText.some(
      (text) =>
        typeof text === 'string' &&
        (text === effectiveMessage ||
          text.includes(effectiveMessage) ||
          effectiveMessage.includes(text)),
    ),
  )
  const primaryFailureReasons = supplementalRequest
    ? effectiveMessage && !requestMessageDuplicated
      ? [effectiveErrorCode, effectiveMessage].filter((value): value is string => Boolean(value))
      : []
    : failureReasons
  const statusOnlyMessage = (() => {
    // The header already labels a null request as "Not processed"; repeating the
    // empty-state sentence here would duplicate the document-level notice.
    if (!fiscal) return undefined
    if (writebackOnlyFailure)
      return 'Fiscal receipt evidence is confirmed; Zoho Books writeback failed. Use the existing writeback recovery path, not another fiscalization attempt.'
    if (isPreExecutionBlocked || isFailed) return undefined
    if (
      statusPresentation.classification === 'outcome_unknown' ||
      statusPresentation.classification === 'reconciliation_required' ||
      isPending ||
      isSucceeded ||
      statusPresentation.classification === 'queued' ||
      statusPresentation.classification === 'in_progress' ||
      statusPresentation.classification === 'unavailable'
    )
      return statusPresentation.message
    return undefined
  })()
  const verificationUrl = safeVerificationUrl(fiscal?.kraQrUrl)
  return (
    <article className="document-detail">
      <header className="document-detail-header">
        <div>
          <span className="eyebrow">{kind === 'invoice' ? 'INVOICE' : 'CREDIT NOTE'}</span>
          <h2>{documentNumber(doc, kind) || data.zohoDocumentId}</h2>
          <p>{doc.customer_name || 'Customer unavailable'}</p>
          <p className="document-detail-header-meta">
            {documentDate(doc.date)}
            {doc.total != null
              ? ` · ${doc.currency_code ? `${doc.currency_code} ` : ''}${documentAmount(doc.total)}`
              : ''}
          </p>
        </div>
        <div className="document-status-pair">
          {showBooksLink && <ZohoBooksLink kind={kind} zohoDocumentId={data.zohoDocumentId} />}
          <span>
            Zoho status <DocumentStatus value={doc.status} source="zoho" />
          </span>
          <span>
            Fiscalization{' '}
            {fiscal === null ? (
              <span className="badge neutral">Not processed</span>
            ) : (
              <DocumentStatus value={fiscal.status} source="fiscal" />
            )}
          </span>
        </div>
      </header>
      <FailureDiagnostic
        diagnostic={currentDiagnostic}
        prominent={statusPresentation.shouldShowFailureHeading}
        failureState={statusPresentation.failureState}
        failureReasons={primaryFailureReasons}
        statusOnlyMessage={statusOnlyMessage}
        errorCode={effectiveErrorCode}
        recordedMessage={effectiveMessage}
      />
      {fiscalizationRequestSupplement?.status === 'loading' && fiscal?.requestId && (
        <p className="document-diagnostic-availability" role="status">
          Loading request-level fiscalization diagnostics. Source document information remains
          available while this is checked.
        </p>
      )}
      {(fiscalizationRequestSupplement?.status === 'unavailable' ||
        fiscalizationRequestSupplement?.status === 'identity-mismatch') && (
        <p className="document-diagnostic-availability" role="status">
          Request-level diagnostic details are unavailable. The source document and any embedded
          fiscalization evidence remain available.
        </p>
      )}
      <nav className="document-detail-sections" aria-label="Document detail sections">
        <a href="#document-information">Document information</a>
        <a href="#line-items">Line items</a>
        <a href="#document-totals">Financials</a>
        <a href="#fiscalization-summary">Fiscalization</a>
        {writebackOperation && <a href="#related-writeback">Writeback</a>}
        <a href="#attempt-history">Attempt history</a>
      </nav>
      <section
        id="document-information"
        className="document-section"
        aria-label="Document information"
      >
        <h3>Document information</h3>
        <dl className="document-fields">
          <Field label="Document type">{data.documentType}</Field>
          <Field label="Zoho document ID">{data.zohoDocumentId}</Field>
          <Field label="Document number">{documentNumber(doc, kind)}</Field>
          <Field label="Customer">{doc.customer_name}</Field>
          <Field label="Customer ID">{doc.customer_id}</Field>
          <Field label="Document date">{documentDate(doc.date)}</Field>
          {kind === 'invoice' && <Field label="Due date">{documentDate(doc.due_date)}</Field>}
          <Field label="Currency">{doc.currency_code}</Field>
          {kind === 'invoice' && (
            <>
              <Field label="Payment terms">{doc.payment_terms_label}</Field>
              <Field label="Payment terms (days)">
                {doc.payment_terms == null ? null : documentAmount(doc.payment_terms)}
              </Field>
            </>
          )}
          <Field label="Source discount">{doc.discount}</Field>
          <Field label="Discount type">{doc.discount_type}</Field>
          <Field label="Discount before tax">
            {doc.is_discount_before_tax == null ? null : doc.is_discount_before_tax ? 'Yes' : 'No'}
          </Field>
          <Field label="Tax inclusive">
            {doc.is_inclusive_tax == null ? null : doc.is_inclusive_tax ? 'Yes' : 'No'}
          </Field>
          <Field label="Reference">{doc.reference_number}</Field>
          <Field label="Created (Nairobi)">{documentDate(doc.created_time, true)}</Field>
          <Field label="Modified (Nairobi)">
            {documentDate(
              doc.last_modified_time ?? (kind === 'credit_note' ? doc.updated_time : undefined),
              true,
            )}
          </Field>
          {kind === 'credit_note' && (
            <Field label="Related invoice">
              <RelatedInvoice document={doc} />
            </Field>
          )}
          {address && (
            <Field label="Billing address">
              {[
                address.attention,
                address.address,
                address.street2,
                address.city,
                address.state,
                address.zip,
                address.country,
              ]
                .filter(Boolean)
                .join(', ')}
            </Field>
          )}
        </dl>
      </section>
      <section id="line-items" className="document-section document-lines" aria-label="Line items">
        <h3>Original Zoho line items</h3>
        <p className="api-note">
          Original values supplied by Zoho Books. Persisted snapshots and G03 command values appear
          separately below.
        </p>
        {doc.line_items?.length ? (
          <div
            className="document-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Line items table"
          >
            <table className="document-table">
              <thead>
                <tr>
                  <th scope="col">Item / description</th>
                  <th scope="col">Item ID / SKU</th>
                  <th scope="col">Unit</th>
                  <th scope="col" className="document-numeric">
                    Quantity
                  </th>
                  <th scope="col" className="document-numeric">
                    Unit price
                  </th>
                  <th scope="col" className="document-numeric">
                    Discount
                  </th>
                  <th scope="col">Tax</th>
                  <th scope="col" className="document-numeric">
                    Tax amount
                  </th>
                  <th scope="col">Tax classification</th>
                  <th scope="col" className="document-numeric">
                    Line total
                  </th>
                  <th scope="col">HS code / name (Zoho)</th>
                  <th scope="col">Line subtotal</th>
                </tr>
              </thead>
              <tbody>
                {doc.line_items.map((line, index) => (
                  <tr key={index}>
                    <td>
                      <small className="document-line-number">Line {index + 1}</small>
                      <strong>{line.name || '—'}</strong>
                      {line.description && (
                        <small className="document-line-description">{line.description}</small>
                      )}
                    </td>
                    <td>
                      {line.item_id || 'Unavailable'}
                      <small className="document-line-description">
                        {line.sku || 'Unavailable'}
                      </small>
                    </td>
                    <td>{line.unit || 'Unavailable'}</td>
                    <td className="document-numeric">{documentAmount(line.quantity)}</td>
                    <td className="document-numeric">{documentAmount(line.rate)}</td>
                    <td className="document-numeric">
                      {documentAmount(line.discount_amount)}
                      {line.discount != null && (
                        <small className="document-line-description">
                          Source discount: {line.discount}
                        </small>
                      )}
                    </td>
                    <td>
                      {line.tax_name || '—'}
                      {line.tax_percentage != null && (
                        <small className="document-line-description">{line.tax_percentage}%</small>
                      )}
                      {line.tax_id != null && (
                        <small className="document-line-description">Tax ID: {line.tax_id}</small>
                      )}
                      {line.line_item_taxes?.map((tax, taxIndex) => (
                        <small
                          className="document-line-description"
                          key={`${index}-tax-${taxIndex}`}
                        >
                          {tax.tax_name || 'Recorded line tax'}
                          {tax.tax_percentage != null ? ` · ${tax.tax_percentage}%` : ''}
                        </small>
                      ))}
                    </td>
                    <td className="document-numeric">
                      {line.line_item_taxes?.length
                        ? line.line_item_taxes.map((tax, taxIndex) => (
                            <small
                              className="document-line-description"
                              key={`${index}-tax-amount-${taxIndex}`}
                            >
                              {tax.tax_name || 'Tax'}: {documentAmount(tax.tax_amount)}
                            </small>
                          ))
                        : documentAmount(line.tax_amount)}
                    </td>
                    <td>
                      {line.tax_category_code || line.tax_category_name ? (
                        <>
                          {line.tax_category_code || '—'}
                          {line.tax_category_name && (
                            <small className="document-line-description">
                              {line.tax_category_name}
                            </small>
                          )}
                        </>
                      ) : (
                        'Unavailable'
                      )}
                    </td>
                    <td className="document-numeric">{documentAmount(line.item_total)}</td>
                    <td>
                      {line.hs_code || 'Unavailable'}
                      <small className="document-line-description">
                        {line.hs_name || 'Unavailable'}
                      </small>
                    </td>
                    <td>{documentAmount(line.line_subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="document-muted">Line items unavailable from the source response.</p>
        )}
      </section>
      <section
        id="document-totals"
        className="document-section document-financials"
        aria-label="Document totals"
      >
        <div>
          <h3>Notes and terms</h3>
          <p className="document-notes">{doc.notes || 'Notes unavailable.'}</p>
          {doc.terms && <p className="document-notes">{doc.terms}</p>}
          {!!doc.taxes?.length && (
            <>
              <h3>Taxes supplied by source</h3>
              <dl className="document-tax-list">
                {doc.taxes.map((tax, index) => (
                  <Field
                    key={index}
                    label={`${tax.tax_name || 'Tax'}${tax.tax_percentage != null ? ` (${tax.tax_percentage}%)` : ''}`}
                  >
                    {documentAmount(tax.tax_amount)}
                    {tax.tax_id != null && (
                      <small className="document-line-description">Tax ID: {tax.tax_id}</small>
                    )}
                  </Field>
                ))}
              </dl>
            </>
          )}
        </div>
        <dl className="document-totals">
          <Field label="Subtotal">{documentAmount(doc.sub_total)}</Field>
          <Field label="Discount">{documentAmount(doc.discount_total)}</Field>
          <Field label="Tax">{documentAmount(doc.tax_total)}</Field>
          <Field label="Adjustment">{documentAmount(doc.adjustment)}</Field>
          <Field label={`Total${doc.currency_code ? ` (${doc.currency_code})` : ''}`}>
            {documentAmount(doc.total)}
          </Field>
          <Field label={kind === 'invoice' ? 'Balance due' : 'Remaining credit balance'}>
            {documentAmount(doc.balance)}
          </Field>
          {kind === 'invoice' && (
            <>
              <Field label="Payments received">{documentAmount(doc.payment_made)}</Field>
              <Field label="Credits applied">{documentAmount(doc.credits_applied)}</Field>
            </>
          )}
          {kind === 'credit_note' && (
            <Field label="Credits used">{documentAmount(doc.total_credits_used)}</Field>
          )}
        </dl>
      </section>
      <ReceiptReconciliation value={resolveReceiptReconciliation(data)} />
      {writebackOperation && (
        <section
          id="related-writeback"
          className="document-section"
          aria-label="Related writeback operation"
        >
          <h3>Related Zoho writeback operation</h3>
          <p className="api-note">
            Writeback status is independent of fiscalization status. This is the persisted operation
            associated with the selected Zoho document.
          </p>
          <dl className="document-fields">
            <Field label="Writeback status">
              <DocumentStatus value={writebackOperation.status} source="writeback" />
            </Field>
            <Field label="Writeback operation ID">{writebackOperation.writebackId}</Field>
            <Field label="Fiscalization request ID">{writebackOperation.requestId}</Field>
            <Field label="Error category">{writebackOperation.errorCategory}</Field>
            <Field label="Last error">{writebackOperation.errorDetails}</Field>
            <Field label="Retry count">{writebackOperation.retryCount}</Field>
            <Field label="Provider exchanges">{writebackOperation.providerExchangeCount}</Field>
            <Field label="Next retry (local time)">
              {writebackOperation.nextRetryAt
                ? documentDate(writebackOperation.nextRetryAt, true)
                : 'Not scheduled'}
            </Field>
            <Field label="Completed (local time)">
              {writebackOperation.completedAt
                ? documentDate(writebackOperation.completedAt, true)
                : 'Not completed'}
            </Field>
            <Field label="Fields written count">
              {writebackOperation.fieldsWrittenCount ?? 'Not reported'}
            </Field>
            <Field label="Written field names">
              {writebackOperation.fieldsWritten?.length
                ? writebackOperation.fieldsWritten.join(', ')
                : 'Names not available'}
            </Field>
            <Field label="Fields remaining count">
              {writebackOperation.fieldsRemainingCount ?? 'Not reported'}
            </Field>
            <Field label="Remaining field names">
              {writebackOperation.fieldsRemaining?.length
                ? writebackOperation.fieldsRemaining.join(', ')
                : 'Names not available'}
            </Field>
            <Field label="Manual intervention required">
              {writebackOperation.manualInterventionRequired == null
                ? null
                : writebackOperation.manualInterventionRequired
                  ? 'Yes'
                  : 'No'}
            </Field>
          </dl>
        </section>
      )}
      <section
        id="fiscalization-summary"
        className="document-section"
        aria-label="Fiscalization summary"
      >
        <h3>Fiscalization summary</h3>
        {fiscal === null ? (
          <p className="document-muted">
            Not processed by this middleware. No fiscalization request is associated with this
            document.
          </p>
        ) : (
          <>
            <dl className="document-fields">
              <Field label="Request ID">
                {fiscal.requestId ? (
                  <Link
                    className="document-number"
                    to={`/requests?${new URLSearchParams({ id: fiscal.requestId, kind })}`}
                  >
                    {fiscal.requestId}
                  </Link>
                ) : null}
              </Field>
              <Field label="Persisted status">
                <DocumentStatus value={fiscal.status} source="fiscal" />
              </Field>
              <Field label="Execution status">{fiscal.executionStatus}</Field>
              <Field label="Device outcome">{fiscal.deviceOutcome}</Field>
              <Field label="KRA transmission status">{fiscal.kraTransmissionStatus}</Field>
              <Field label="Reconciliation status">{fiscal.reconciliationStatus}</Field>
              <Field label="Zoho writeback status">{fiscal.writebackStatus}</Field>
              <Field label="Attempt count">{fiscal.attemptCount}</Field>
              <Field label="Submitted (Nairobi)">{documentDate(fiscal.submittedAt, true)}</Field>
              <Field label="Execution started (Nairobi)">
                {documentDate(fiscal.startedAt, true)}
              </Field>
              <Field label="Execution completed (Nairobi)">
                {documentDate(fiscal.completedAt, true)}
              </Field>
              <Field label="Receipt confirmed">
                {fiscal.receiptConfirmed == null
                  ? 'Unavailable'
                  : fiscal.receiptConfirmed
                    ? 'Yes'
                    : 'No'}
              </Field>
              <Field label="Requires manual review">
                {fiscal.requiresManualReview == null
                  ? 'Unavailable'
                  : fiscal.requiresManualReview
                    ? 'Yes'
                    : 'No'}
              </Field>
              <Field label="CU receipt number">{fiscal.cuReceiptNumber}</Field>
              {kind === 'credit_note' && fiscal.originalInvoice && (
                <>
                  <Field label="Original invoice">
                    {fiscal.originalInvoice.zohoInvoiceId ? (
                      <Link
                        to={`/invoices?id=${encodeURIComponent(fiscal.originalInvoice.zohoInvoiceId)}`}
                        aria-label={`Open original invoice ${fiscal.originalInvoice.invoiceNumber ?? fiscal.originalInvoice.zohoInvoiceId}`}
                      >
                        {fiscal.originalInvoice.invoiceNumber ??
                          fiscal.originalInvoice.zohoInvoiceId}
                      </Link>
                    ) : (
                      fiscal.originalInvoice.invoiceNumber
                    )}
                  </Field>
                  <Field label="Original invoice CU receipt">
                    {fiscal.originalInvoice.cuReceiptNumber}
                  </Field>
                </>
              )}
              <Field label="Fiscalized at (Nairobi)">
                {documentDate(fiscal.fiscalizedAt, true)}
              </Field>
              {fiscal.errorCategory && (
                <Field label="Recorded error category">{fiscal.errorCategory}</Field>
              )}
              {recordedError && <Field label="Recorded technical detail">{recordedError}</Field>}
              {fiscal.outcomeUnknownReason && (
                <Field label="Outcome uncertainty">{fiscal.outcomeUnknownReason}</Field>
              )}
              {fiscal.capabilityBlockers?.length ? (
                <Field label="Capability blockers">{fiscal.capabilityBlockers.join(', ')}</Field>
              ) : null}
              <Field label="KRA QR verification">
                {verificationUrl ? (
                  <a
                    className="document-number document-qr-link"
                    href={verificationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                  >
                    Open KRA verification <ExternalLink size={13} />
                  </a>
                ) : (
                  fiscal.kraQrUrl
                )}
              </Field>
            </dl>
            {latestAttempt && (
              <dl className="document-fields" aria-label="Latest fiscalization attempt">
                <Field label="Latest attempt number">{latestAttempt.attemptNumber}</Field>
                <Field label="Latest attempt outcome">
                  {latestAttempt.outcome ?? latestAttempt.status}
                </Field>
                <Field label="Latest processing stage">
                  {attemptStageLabel(latestAttempt.stage)}
                </Field>
                <Field label="Latest attempt timestamp">
                  {documentDate(latestAttempt.completedAt ?? latestAttempt.startedAt, true)}
                </Field>
              </dl>
            )}
            {receiptConfirmed && fiscal.writebackStatus === 'failed' && (
              <p className="api-note">
                Fiscal receipt evidence is confirmed and Zoho Books writeback failed. Use the
                existing writeback recovery path; do not issue another fiscal receipt.
              </p>
            )}
            {statusPresentation.classification !== 'outcome_unknown' &&
              (fiscal.executionStatus === 'OutcomeUnknown' ||
                fiscal.deviceOutcome === 'OutcomeUnknown' ||
                fiscal.requiresManualReview) && (
                <p className="g03-warning" role="alert">
                  This result is unknown or requires manual review. Investigate the execution
                  evidence before taking further action.
                </p>
              )}
            <h3 className="document-attempt-heading">Persisted fiscalization snapshot</h3>
            {fiscal.snapshot ? (
              <>
                <p className="document-muted">
                  Unrestricted source item text and identifiers without a verified value format are
                  omitted from this response. Numeric line values remain available.
                </p>
                <p>Captured: {documentDate(fiscal.snapshot.capturedAt, true)}</p>
                <div
                  className="document-table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Persisted line items"
                >
                  <table className="document-table">
                    <thead>
                      <tr>
                        <th scope="col">Quantity</th>
                        <th scope="col">Original unit price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fiscal.snapshot.lineItems?.map((line, index) => (
                        <tr key={index}>
                          <td>{documentAmount(line.quantity)}</td>
                          <td>{documentAmount(line.unitPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="document-muted">Persisted fiscalization snapshot unavailable.</p>
            )}
            <h3 className="document-attempt-heading">G03 command summary</h3>
            {fiscal.commandSequence?.length ? (
              fiscal.commandSequence.map((command, index) => (
                <details className="document-command" key={index}>
                  <summary>
                    {index + 1}. {command.command}
                  </summary>
                  <p className="document-muted">
                    Raw device payloads are excluded from Dashboard responses to protect sensitive
                    information.
                  </p>
                </details>
              ))
            ) : (
              <p className="document-muted">Validated G03 command names are unavailable.</p>
            )}
            <div className="document-provenance-grid">
              <section>
                <h3>Validated fiscal receipt evidence</h3>
                <dl className="document-fields">
                  <Field label="CU receipt number">{fiscal.deviceValues?.cuReceiptNumber}</Field>
                  <Field label="KRA QR URL">{fiscal.deviceValues?.kraQrUrl}</Field>
                  <Field label="Fiscalized at">{fiscal.deviceValues?.fiscalizedAt}</Field>
                </dl>
              </section>
              <section>
                <h3>Validated values written back to Zoho</h3>
                <dl className="document-fields">
                  <Field label="CU receipt number">{fiscal.writebackValues?.cuReceiptNumber}</Field>
                  <Field label="KRA QR URL">{fiscal.writebackValues?.kraQrUrl}</Field>
                  <Field label="Fiscalized at">{fiscal.writebackValues?.fiscalizedAt}</Field>
                </dl>
              </section>
            </div>
            <h3 id="attempt-history" className="document-attempt-heading">
              Attempt history
            </h3>
            {executionHistory.length > 0 ? (
              <details className="document-command">
                <summary>Show {executionHistory.length} recorded attempts</summary>
                <div
                  className="document-table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Attempt history table"
                >
                  <table className="document-table">
                    <thead>
                      <tr>
                        <th scope="col">Attempt</th>
                        <th scope="col">Status</th>
                        <th scope="col">Stage</th>
                        <th scope="col">Started (Nairobi)</th>
                        <th scope="col">Completed (Nairobi)</th>
                        <th scope="col">Recorded diagnostic</th>
                        <th scope="col">Safe command summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {executionHistory.map((attempt, index) => (
                        <tr key={`${attempt.attemptNumber ?? 'unknown'}-${index}`}>
                          <td>{attempt.attemptNumber ?? '—'}</td>
                          <td>
                            <DocumentStatus
                              value={attempt.outcome ?? attempt.status}
                              source="fiscal"
                            />
                          </td>
                          <td>{attemptStageLabel(attempt.stage) || '—'}</td>
                          <td>{documentDate(attempt.startedAt, true)}</td>
                          <td>{documentDate(attempt.completedAt, true)}</td>
                          <td>
                            {attempt.errorCategory || attempt.errorCode ? (
                              <>
                                <strong>{attempt.errorCategory || attempt.errorCode}</strong>
                                {(attempt.errorDetails || attempt.errorMessage) && (
                                  <small className="document-line-description">
                                    {attempt.errorDetails || attempt.errorMessage}
                                  </small>
                                )}
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            {attempt.commandSequence?.length || attempt.deviceEvidence?.length ? (
                              <>
                                {attempt.commandSequence?.length ? (
                                  <ul className="document-safe-commands">
                                    {attempt.commandSequence.map((command, commandIndex) => (
                                      <li key={commandIndex}>{command.command}</li>
                                    ))}
                                  </ul>
                                ) : null}
                                {attempt.deviceEvidence?.length ? (
                                  <details className="document-device-evidence-details">
                                    <summary>
                                      Show {attempt.deviceEvidence.length} recorded device command
                                      {attempt.deviceEvidence.length === 1 ? '' : 's'}
                                    </summary>
                                    <DeviceEvidenceDetails events={attempt.deviceEvidence} />
                                  </details>
                                ) : null}
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ) : (
              <p className="document-muted">
                Attempt history unavailable from the source response.
              </p>
            )}
          </>
        )}
      </section>
      <footer className="document-detail-footer">
        Read-only source information. Amounts and taxes are displayed as supplied.
      </footer>
    </article>
  )
}
