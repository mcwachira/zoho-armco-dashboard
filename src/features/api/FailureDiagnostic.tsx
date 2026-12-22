import type { SafeFiscalizationFailureDiagnostic } from './failure-diagnostic'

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
}: {
  diagnostic?: SafeFiscalizationFailureDiagnostic | null
  attemptNumber?: number
  errorCode?: string | null
  recordedMessage?: string | null
}) {
  const isPreExecutionBlocked = errorCode?.trim().toLowerCase() === 'pre_execution_blocked'
  if (diagnostic === undefined && !isPreExecutionBlocked) return null
  const title =
    attemptNumber === undefined ? 'Request diagnostic' : `Attempt ${attemptNumber} diagnostic`
  if (diagnostic === null && !isPreExecutionBlocked)
    return <p className="api-muted">{title} unavailable.</p>
  const evidence = diagnostic
    ? (Object.keys(evidenceLabels) as Array<keyof typeof evidenceLabels>).filter(
        (key) => diagnostic.evidence[key] !== undefined,
      )
    : []

  return (
    <section className="failure-diagnostic" aria-label={title}>
      <h4>{title}</h4>
      {isPreExecutionBlocked && (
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
      {diagnostic && <p>{diagnostic.summary}</p>}
      {diagnostic?.observedFailure && (
        <p>
          <strong>Recorded failure:</strong> {diagnostic.observedFailure}
        </p>
      )}
      {diagnostic && <p>{diagnostic.explanation}</p>}
      {diagnostic?.fiscalOutcome === 'confirmed' && diagnostic.writebackState === 'failed' && (
        <p>
          Fiscal receipt evidence is confirmed and Zoho writeback failed. Use the existing writeback
          recovery procedure; do not repeat physical fiscalization.
        </p>
      )}
      <dl>
        {diagnostic && <Fact label="Category" value={categoryLabels[diagnostic.category]} />}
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
      {diagnostic && (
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
