export type FiscalizationPresentationState =
  | 'not_processed'
  | 'queued'
  | 'pending'
  | 'in_progress'
  | 'blocked'
  | 'failed'
  | 'outcome_unknown'
  | 'reconciliation_required'
  | 'succeeded'
  | 'writeback_failed'
  | 'unavailable'

export type FiscalizationStatusInput = {
  status: string | null | undefined
  attemptCount?: number | null
  hasAttemptHistory?: boolean
  errorCode?: string | null
  hasFailureEvidence?: boolean
  receiptConfirmed?: boolean
  transmissionStatus?: string | null
  reconciliationStatus?: string | null
  writebackStatus?: string | null
  queueStatus?: string | null
}

export type FiscalizationStatusPresentation = {
  classification: FiscalizationPresentationState
  message: string
  failureState: 'blocked' | 'failed' | 'unknown' | 'reconciliation' | undefined
  shouldShowFailureHeading: boolean
  axes: {
    fiscalization: string | null
    receipt: 'confirmed' | 'uncertain' | 'not_confirmed'
    transmission: string | null
    reconciliation: string | null
    writeback: string | null
    queue: string | null
  }
}

const normalize = (value: string | null | undefined) =>
  value?.trim().toLowerCase().replaceAll('-', '_')

/**
 * Derives operator-facing fiscalization status without conflating receipt,
 * transmission, reconciliation, writeback, or queue state.
 */
export function fiscalizationStatusPresentation(
  input: FiscalizationStatusInput,
): FiscalizationStatusPresentation {
  const state = normalize(input.status)
  const code = normalize(input.errorCode)
  const writeback = normalize(input.writebackStatus)
  const preExecutionBlocked = code === 'pre_execution_blocked' || state === 'blocked_capability'
  const confirmed = input.receiptConfirmed === true
  const succeeded = ['succeeded', 'completed', 'fiscalized'].includes(state ?? '')
  const unknown = ['outcomeunknown', 'outcome_unknown'].includes(state ?? '')
  const reconciliationRequired = state === 'reconciliation_required'
  const writebackFailed = confirmed && writeback === 'failed'

  let classification: FiscalizationPresentationState
  let message: string
  let failureState: FiscalizationStatusPresentation['failureState']

  if (succeeded) {
    classification = writebackFailed ? 'writeback_failed' : 'succeeded'
    message = writebackFailed
      ? 'Fiscal receipt evidence is confirmed; Zoho Books writeback failed. Use existing writeback recovery, not another fiscalization attempt.'
      : confirmed
        ? 'Fiscalization is recorded as succeeded and receipt evidence is confirmed.'
        : 'Fiscalization is recorded as succeeded, but confirmed receipt evidence is unavailable in this response.'
    failureState = undefined
  } else if (preExecutionBlocked) {
    classification = 'blocked'
    message = input.hasFailureEvidence
      ? 'Fiscalization is blocked before physical execution. Review the recorded blocker evidence.'
      : 'The detailed pre-execution blocker reason is unavailable here.'
    failureState = 'blocked'
  } else if (unknown) {
    classification = 'outcome_unknown'
    message = 'Fiscalization outcome is unknown. Review the available execution evidence.'
    failureState = 'unknown'
  } else if (reconciliationRequired) {
    classification = 'reconciliation_required'
    message =
      'Fiscalization requires reconciliation. Review receipt and attempt evidence before taking further action.'
    failureState = 'reconciliation'
  } else if (state === 'failed') {
    classification = 'failed'
    message = input.hasFailureEvidence
      ? 'Fiscalization failed. Review the recorded failure evidence below.'
      : 'Fiscalization failed, but the Middleware did not provide a failure reason.'
    failureState = 'failed'
  } else if (state === 'pending' || state === 'accepted' || state === 'awaiting_execution') {
    classification = state === 'pending' ? 'pending' : 'queued'
    message =
      state === 'pending'
        ? input.attemptCount === 0 && !input.hasAttemptHistory && !input.hasFailureEvidence
          ? 'Fiscalization is pending. No execution attempt or failure reason has been recorded.'
          : input.attemptCount === 0 && !input.hasAttemptHistory && input.hasFailureEvidence
            ? 'Fiscalization is pending. Recorded diagnostic evidence is available; review it below.'
            : 'Fiscalization is pending. Review the recorded attempt history below.'
        : 'Fiscalization is waiting for execution.'
    failureState = undefined
  } else if (
    state === 'ready' ||
    state === 'validating' ||
    state === 'queued' ||
    state === 'accepted_and_queued'
  ) {
    classification = 'queued'
    message = 'Fiscalization is waiting for execution.'
    failureState = undefined
  } else if (state === 'inprogress' || state === 'in_progress' || state === 'processing') {
    classification = 'in_progress'
    message =
      'Fiscalization is recorded as in progress. Review the current execution evidence below.'
    failureState = undefined
  } else if (state === null || state === undefined || state === '') {
    classification = 'not_processed'
    message = 'Fiscalization has not been submitted.'
    failureState = undefined
  } else {
    classification = 'unavailable'
    message = 'Fiscalization status is unavailable or not recognized.'
    failureState = undefined
  }

  return {
    classification,
    message,
    failureState,
    shouldShowFailureHeading: classification === 'blocked' || classification === 'failed',
    axes: {
      fiscalization: input.status ?? null,
      receipt: confirmed ? 'confirmed' : unknown ? 'uncertain' : 'not_confirmed',
      transmission: input.transmissionStatus ?? null,
      reconciliation: input.reconciliationStatus ?? null,
      writeback: input.writebackStatus ?? null,
      queue: input.queueStatus ?? null,
    },
  }
}
