import type { SafeFiscalizationFailureDiagnostic } from './failure-diagnostic'
import { safeDiagnosticText } from './diagnostic-safety'
import { parsePreExecutionDiagnostics } from './pre-execution-diagnostics'

const categoryLabels: Record<SafeFiscalizationFailureDiagnostic['category'], string> = {
  customer_pin: 'Customer PIN',
  tax_configuration: 'Tax configuration',
  hs_code: 'HS code',
  item_registration: 'Item registration',
  receipt_opening: 'Receipt opening',
  payment: 'Payment',
  receipt_closing: 'Receipt closing',
  credit_note_reference: 'Credit-note reference',
  financial_discrepancy: 'Financial discrepancy',
  device_rejection: 'Device rejection',
  device_transport: 'Device transport',
  zoho_upstream: 'Zoho upstream',
  fiscal_evidence: 'Fiscal evidence',
  reconciliation: 'Reconciliation',
  writeback: 'Writeback',
  unknown: 'Unknown',
}

const outcomeLabels: Record<SafeFiscalizationFailureDiagnostic['fiscalOutcome'], string> = {
  confirmed: 'Confirmed',
  uncertain: 'Uncertain',
  not_confirmed: 'Not confirmed by the available evidence. A receipt may still have been issued.',
  unknown: 'Unknown',
}

const evidenceLabels = {
  commandName: 'Command',
  finalCommandOutcome: 'Command outcome',
  parsedDeviceResultCode: 'Device result code',
  sourceVatPercentage: 'Source VAT (%)',
  fiscalVatRate: 'Fiscal VAT rate',
  attemptNumber: 'Attempt number',
}

function Fact({ label, value }: { label: string; value?: string | number }) {
  if (value === undefined) return null
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

export function FailureDiagnostic({
  diagnostic,
  attemptNumber,
  errorCode,
  recordedMessage,
  prominent = false,
  statusOnlyMessage,
  failureState,
  failureReasons = [],
}: {
  diagnostic?: SafeFiscalizationFailureDiagnostic | null
  attemptNumber?: number
  errorCode?: string | null
  recordedMessage?: string | null
  prominent?: boolean
  statusOnlyMessage?: string
  failureState?: 'failed' | 'blocked' | 'reconciliation' | 'unknown'
  failureReasons?: readonly string[]
}) {
  const isPreExecutionBlocked = errorCode?.trim().toLowerCase() === 'pre_execution_blocked'
  const isBlocked = isPreExecutionBlocked || failureState === 'blocked'
  const isWritebackOnlyFailure =
    diagnostic?.category === 'writeback' &&
    diagnostic.fiscalOutcome === 'confirmed' &&
    diagnostic.writebackState === 'failed'
  const showProminentFailure =
    isPreExecutionBlocked || failureState !== undefined || isWritebackOnlyFailure
  if (
    diagnostic === undefined &&
    !isPreExecutionBlocked &&
    !prominent &&
    !statusOnlyMessage &&
    failureState === undefined
  )
    return null
  const title =
    attemptNumber === undefined ? 'Request diagnostic' : `Attempt ${attemptNumber} diagnostic`
  if (
    diagnostic === null &&
    !isPreExecutionBlocked &&
    !prominent &&
    !statusOnlyMessage &&
    failureState === undefined
  )
    return <p className="api-muted">{title} unavailable.</p>
  const evidence = diagnostic
    ? (Object.keys(evidenceLabels) as Array<keyof typeof evidenceLabels>).filter(
        (key) => diagnostic.evidence[key] !== undefined,
      )
    : []
  const prominentTitle = isBlocked
    ? 'FISCALIZATION BLOCKED'
    : failureState === 'reconciliation'
      ? 'FISCALIZATION REQUIRES RECONCILIATION'
      : failureState === 'unknown'
        ? 'FISCALIZATION OUTCOME UNKNOWN'
        : isWritebackOnlyFailure
          ? 'WRITEBACK FAILED — RECEIPT CONFIRMED'
          : 'FISCALIZATION FAILED'
  const safeFailureReasons = failureReasons
    .filter((value) => value.length > 0 && value.length <= 8192)
    .map(safeDiagnosticText)
    .filter((value, index, values) => value !== '[redacted]' && values.indexOf(value) === index)
  const safeStatusOnlyMessage =
    statusOnlyMessage && statusOnlyMessage.length <= 8192
      ? safeDiagnosticText(statusOnlyMessage)
      : undefined
  const includeStatusOnlyMessage =
    !failureState || failureState === 'unknown' || failureState === 'reconciliation'
  const parsedPreExecution =
    isPreExecutionBlocked && recordedMessage
      ? parsePreExecutionDiagnostics(recordedMessage)
      : undefined
  const hasParsedPlanDetails = Boolean(
    parsedPreExecution?.blockerCodes.length || parsedPreExecution?.diagnostics.length,
  )
  const safeRecordedMessage = recordedMessage ? safeDiagnosticText(recordedMessage) : undefined
  const prominentReasons = [
    ...safeFailureReasons.filter(
      (reason) =>
        !(
          hasParsedPlanDetails &&
          (reason === safeRecordedMessage ||
            parsedPreExecution?.blockerCodes.some(
              (code) =>
                reason === code ||
                reason === `Blocker: ${code}` ||
                reason === `Recorded blocker: ${code}`,
            ))
        ),
    ),
    includeStatusOnlyMessage ? safeStatusOnlyMessage : undefined,
    parsedPreExecution?.fallbackMessage,
    ...(hasParsedPlanDetails
      ? []
      : [diagnostic?.observedFailure, diagnostic?.summary, diagnostic?.explanation]),
  ]
    .filter(
      (value): value is string =>
        typeof value === 'string' && value.length > 0 && value.length <= 8192,
    )
    .map(safeDiagnosticText)
    .filter((value, index, values) => value !== '[redacted]' && values.indexOf(value) === index)
  const prominentEvidence = diagnostic
    ? [
        ['Processing stage', diagnostic.evidence.stage],
        ['Affected product', diagnostic.evidence.itemName],
        ['SKU', diagnostic.evidence.sku],
        ['Device result code', diagnostic.evidence.parsedDeviceResultCode],
        ['Device error code', diagnostic.evidence.errorCode],
        ['STE1', diagnostic.evidence.STE1],
        ['STE2', diagnostic.evidence.STE2],
        ['FPLibErrorCode', diagnostic.evidence.FPLibErrorCode],
      ].filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    : []

  return (
    <section className="failure-diagnostic" aria-label={title}>
      {safeStatusOnlyMessage && !showProminentFailure && (
        <div className="failure-diagnostic-status-summary" role="status">
          <p>{safeStatusOnlyMessage}</p>
          {safeFailureReasons.length > 0 && (
            <ul aria-label="Available failure evidence">
              {safeFailureReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {showProminentFailure && (
        <div className="api-error-evidence failure-diagnostic-prominent" role="alert">
          <div>
            <h3 className="failure-diagnostic-prominent__title">{prominentTitle}</h3>
            {prominentReasons.length > 0 ? (
              prominentReasons.map((reason) => (
                <p className="failure-diagnostic-prominent__reason" key={reason}>
                  {reason}
                </p>
              ))
            ) : !parsedPreExecution?.blockerCodes.length &&
              !parsedPreExecution?.diagnostics.length ? (
              <p className="failure-diagnostic-prominent__reason">
                {isBlocked
                  ? 'The detailed pre-execution blocker reason is unavailable here.'
                  : failureState === 'reconciliation'
                    ? 'Reconciliation is required, but a more specific recorded reason is unavailable.'
                    : failureState === 'unknown'
                      ? 'Fiscalization outcome is unknown. Review the available execution evidence.'
                      : 'Fiscalization failed, but the Middleware did not provide a failure reason.'}
              </p>
            ) : null}
            {diagnostic?.guidance && (
              <p>
                <strong>Recommended action:</strong> {diagnostic.guidance}
              </p>
            )}
            {isPreExecutionBlocked && (
              <>
                {parsedPreExecution?.blockerCodes.length ? (
                  <p>
                    <strong>Recorded blocker:</strong> {parsedPreExecution.blockerCodes.join(', ')}
                  </p>
                ) : null}
                <p>No physical attempt is recorded for this request.</p>
                <p>Receipt issuance is not confirmed by this diagnostic.</p>
                {parsedPreExecution?.diagnostics.length ? (
                  <div className="failure-diagnostic-plan-details">
                    <strong>Recorded plan diagnostics</strong>
                    <ul>
                      {parsedPreExecution.diagnostics.map(({ fieldPath, message }) => (
                        <li key={`${fieldPath}:${message}`}>
                          <strong>{fieldPath}:</strong> {message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
            {isWritebackOnlyFailure && (
              <p>
                Fiscal receipt evidence is confirmed and Zoho writeback failed. Use the existing
                writeback recovery procedure; do not repeat physical fiscalization.
              </p>
            )}
            {prominentEvidence.length > 0 && (
              <ul aria-label="Available failure evidence">
                {prominentEvidence.map(([label, value]) => (
                  <li key={label}>
                    <strong>{label}:</strong> {value}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      <h4>{title}</h4>
      {isPreExecutionBlocked && !showProminentFailure && (
        <div role="status">
          <p>
            <strong>Fiscalization was blocked before device execution.</strong>
          </p>
          <p>No physical attempt is recorded for this request.</p>
          <p>Receipt issuance is not confirmed by this diagnostic.</p>
          {!diagnostic && recordedMessage && (
            <p>
              <strong>Recorded pre-execution blocker details:</strong> {recordedMessage}
            </p>
          )}
          {!diagnostic && !recordedMessage && (
            <p>The detailed pre-execution blocker reason is unavailable here.</p>
          )}
        </div>
      )}
      {diagnostic && !showProminentFailure && <p>{diagnostic.summary}</p>}
      {diagnostic?.observedFailure && !showProminentFailure && (
        <p>
          <strong>Recorded failure:</strong> {diagnostic.observedFailure}
        </p>
      )}
      {diagnostic && !showProminentFailure && <p>{diagnostic.explanation}</p>}
      {diagnostic?.fiscalOutcome === 'confirmed' &&
        diagnostic.writebackState === 'failed' &&
        !showProminentFailure && (
          <p>
            Fiscal receipt evidence is confirmed and Zoho writeback failed. Use the existing
            writeback recovery procedure; do not repeat physical fiscalization.
          </p>
        )}
      <dl>
        {diagnostic && !(isPreExecutionBlocked && diagnostic.category === 'unknown') && (
          <Fact label="Failure classification" value={categoryLabels[diagnostic.category]} />
        )}
        {diagnostic && <Fact label="Evidence confidence" value={diagnostic.evidenceConfidence} />}
        {diagnostic && (
          <Fact label="Underlying cause confidence" value={diagnostic.causeConfidence} />
        )}
        {diagnostic && (
          <Fact label="Fiscal receipt outcome" value={outcomeLabels[diagnostic.fiscalOutcome]} />
        )}
        {diagnostic && <Fact label="Reconciliation state" value={diagnostic.reconciliationState} />}
        {diagnostic && <Fact label="Writeback state" value={diagnostic.writebackState} />}
        {isPreExecutionBlocked && (
          <Fact label="Recorded error code" value="PRE_EXECUTION_BLOCKED" />
        )}
      </dl>
      {diagnostic && !showProminentFailure && (
        <p className="api-note">
          <strong>Recommended action:</strong> {diagnostic.guidance}
        </p>
      )}
      {diagnostic && evidence.length > 0 && (
        <details>
          <summary>Technical evidence</summary>
          <dl>
            {evidence.map((key) => (
              <Fact key={key} label={evidenceLabels[key]} value={diagnostic.evidence[key]} />
            ))}
          </dl>
        </details>
      )}
    </section>
  )
}
