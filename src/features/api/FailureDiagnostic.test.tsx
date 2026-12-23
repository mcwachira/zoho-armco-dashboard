// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { phase2bWireFixtures as fixtures } from './__fixtures__/phase-2b-dashboard-diagnostics'
import { projectInvoiceRequestDetail } from '../../../api/_lib/request-detail-evidence-projection'
import { dashboardInvoiceDetailBrowserSchema } from './schemas'
import { FailureDiagnostic } from './FailureDiagnostic'

afterEach(cleanup)

function safeDiagnostic(detail: unknown) {
  const projected = projectInvoiceRequestDetail(detail)
  return dashboardInvoiceDetailBrowserSchema.parse(projected).request.failureDiagnostic
}

describe('safe Middleware failure diagnostics', () => {
  it('renders structured PRE_EXECUTION_BLOCKED plan reasons when the exact framing matches', () => {
    const message =
      'Fiscalization was blocked before device contact. Blockers: execution_plan_unavailable. Plan diagnostics: invoice.lines[0].vatClass: Zoho line tax metadata is unsupported or does not establish a device-supported Kenyan VAT treatment.; invoice.customerHsCode: Customer requires a KRA HS code for its VAT treatment.. No device attempt was created.'
    render(
      <FailureDiagnostic
        errorCode="PRE_EXECUTION_BLOCKED"
        recordedMessage={message}
        failureReasons={[message]}
        prominent
      />,
    )
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('FISCALIZATION BLOCKED')
    expect(alert).toHaveTextContent('Recorded blocker: execution_plan_unavailable')
    expect(alert).toHaveTextContent(
      'invoice.lines[0].vatClass: Zoho line tax metadata is unsupported or does not establish a device-supported Kenyan VAT treatment.',
    )
    expect(alert).toHaveTextContent(
      'invoice.customerHsCode: Customer requires a KRA HS code for its VAT treatment.',
    )
    expect(alert).toHaveTextContent('No physical attempt is recorded for this request.')
    expect(alert).not.toHaveTextContent(message)
  })

  it('deduplicates the parsed blocker and aggregate diagnostic prose', () => {
    const message =
      'Fiscalization was blocked before device contact. Blockers: execution_plan_unavailable. Plan diagnostics: invoice.customerHsCode: Customer requires a KRA HS code for its VAT treatment.. No device attempt was created.'
    const diagnostic = {
      ...safeDiagnostic(fixtures.explicitSyntheticPinEvidence)!,
      summary: 'execution_plan_unavailable',
      observedFailure: 'execution_plan_unavailable',
      explanation: 'The execution plan was unavailable.',
    }
    render(
      <FailureDiagnostic
        diagnostic={diagnostic}
        errorCode="PRE_EXECUTION_BLOCKED"
        recordedMessage={message}
        failureReasons={[message, 'execution_plan_unavailable']}
        prominent
      />,
    )
    const alert = screen.getByRole('alert')
    expect(alert.textContent?.match(/execution_plan_unavailable/g)).toHaveLength(1)
    expect(alert).not.toHaveTextContent('The execution plan was unavailable.')
  })

  it('preserves an approved bounded pre-execution message whole when parsing is ambiguous', () => {
    const message = 'Approved blocker detail with an unfamiliar delimiter and additional context.'
    render(
      <FailureDiagnostic errorCode="PRE_EXECUTION_BLOCKED" recordedMessage={message} prominent />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(message)
  })

  it('preserves the structured unknown-cause outcome and numeric device result', async () => {
    const diagnostic = safeDiagnostic(fixtures.invoiceRequestDiagnostic)
    render(<FailureDiagnostic diagnostic={diagnostic} />)
    expect(screen.getByText(diagnostic!.summary)).toBeVisible()
    expect(screen.getByText(diagnostic!.explanation)).toBeVisible()
    expect(screen.getByText('Recommended action:').closest('p')).toHaveTextContent(
      diagnostic!.guidance,
    )
    expect(screen.getByText('Failure classification').nextElementSibling).toHaveTextContent(
      'Device rejection',
    )
    expect(screen.getByText('Underlying cause confidence').nextElementSibling).toHaveTextContent(
      'UNKNOWN',
    )
    expect(screen.getByText('Fiscal receipt outcome').nextElementSibling).toHaveTextContent(
      'Not confirmed by the available evidence',
    )
    await screen.getByText('Technical evidence').click()
    expect(screen.getByText('Device result code').nextElementSibling).toHaveTextContent('40')
    expect(screen.queryByText(/PIN|VAT|HS code|concurrenc|product/i)).toBeNull()
  })

  it('retains recognized command names and numeric zero without forwarding upstream prose', async () => {
    const fixture = fixtures.invoiceRequestDiagnostic
    const request = {
      ...fixture.request,
      failureDiagnostic: {
        ...fixture.request.failureDiagnostic!,
        summary: 'OPAQUE-SECRET-SUMMARY-7c8d4b',
        observedFailure: 'OPAQUE-SECRET-OBSERVATION-11a94f',
        explanation: 'OPAQUE-SECRET-EXPLANATION-3206ab',
        guidance: 'OPAQUE-SECRET-GUIDANCE-982ed1',
        evidence: {
          commandName: 'SellPLUfromExtDB',
          finalCommandOutcome: 'failed_before_transmission',
          parsedDeviceResultCode: 0,
          exceptionMessage: 'OPAQUE-SECRET-EVIDENCE-b8dd31',
        },
      },
      lastError: { code: 'OPAQUE-SECRET-CODE-5e1a20', message: 'OPAQUE-SECRET-ERROR-3b871a' },
    }
    const diagnostic = safeDiagnostic({ request })
    expect(JSON.stringify(diagnostic)).not.toMatch(/OPAQUE-SECRET/)
    render(<FailureDiagnostic diagnostic={diagnostic} />)
    await screen.getByText('Technical evidence').click()
    expect(screen.getByText('SellPLUfromExtDB')).toBeVisible()
    expect(screen.getByText('Command outcome').nextElementSibling).toHaveTextContent(
      'failed_before_transmission',
    )
    expect(screen.getByText('Device result code').nextElementSibling).toHaveTextContent('0')
    expect(screen.getAllByText('[redacted]').length).toBeGreaterThan(0)
  })

  it('drops unknown command names and malformed values from the safe DTO', () => {
    const fixture = fixtures.invoiceRequestDiagnostic
    const request = {
      ...fixture.request,
      failureDiagnostic: {
        ...fixture.request.failureDiagnostic!,
        evidence: {
          commandName: 'UNFAMILIAR-OPAQUE-SECRET-92dc31',
          parsedDeviceResultCode: 9_000_000,
        },
      },
    }
    const diagnostic = safeDiagnostic({ request })
    expect(JSON.stringify(diagnostic)).not.toContain('UNFAMILIAR-OPAQUE-SECRET')
    expect(diagnostic?.evidence.commandName).toBeUndefined()
    expect(diagnostic?.evidence.parsedDeviceResultCode).toBeUndefined()
  })

  it.each([
    ['explicitSyntheticPinEvidence', 'Customer PIN'],
    ['existingHsCodeError', 'HS code'],
    ['syntheticSourceFiscalVatDiscrepancy', 'Tax configuration'],
  ] as const)('preserves the structured category for %s without its source prose', (key, label) => {
    const fixture = fixtures[key]
    const diagnostic = safeDiagnostic(fixture)
    render(<FailureDiagnostic diagnostic={diagnostic} />)
    expect(screen.getByText('Failure classification').nextElementSibling).toHaveTextContent(label)
    expect(screen.getByText(fixture.request.failureDiagnostic!.summary!)).toBeVisible()
  })

  it('renders no diagnostic when the upstream response contains none', () => {
    const diagnostic = safeDiagnostic(fixtures.validSixteenPercentWithCustomerHsCode)
    const { container } = render(<FailureDiagnostic diagnostic={diagnostic} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('explains a pre-execution block from the stable code without inventing blocker evidence', () => {
    const { container } = render(
      <FailureDiagnostic diagnostic={undefined} errorCode="pre_execution_blocked" />,
    )
    expect(screen.getByRole('region', { name: 'Request diagnostic' })).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('FISCALIZATION BLOCKED')
    expect(screen.getByRole('alert')).toHaveTextContent('No physical attempt is recorded')
    expect(screen.getByRole('alert')).toHaveTextContent('Receipt issuance is not confirmed')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The detailed pre-execution blocker reason is unavailable here.',
    )
    expect(screen.getByText('Recorded error code').nextElementSibling).toHaveTextContent(
      'PRE_EXECUTION_BLOCKED',
    )
    expect(container).not.toHaveTextContent(
      /execution_plan_unavailable|device_transport_unverified/i,
    )
  })

  it('does not render arbitrary error codes as pre-execution diagnostics', () => {
    const { container } = render(
      <FailureDiagnostic diagnostic={undefined} errorCode="OPAQUE-SECRET-CODE" />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows only the BFF-approved message for a pre-execution blocker', () => {
    render(
      <FailureDiagnostic
        diagnostic={undefined}
        errorCode="pre_execution_blocked"
        recordedMessage="Synthetic bounded Middleware plan diagnostic text."
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Synthetic bounded Middleware plan diagnostic text.',
    )
    expect(
      screen.queryByText('The detailed pre-execution blocker reason is unavailable here.'),
    ).not.toBeInTheDocument()
  })

  it('renders an opt-in prominent failure summary above technical details', async () => {
    const diagnostic = safeDiagnostic(fixtures.invoiceRequestDiagnostic)
    render(<FailureDiagnostic diagnostic={diagnostic} prominent failureState="failed" />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('FISCALIZATION FAILED')
    expect(alert).toHaveTextContent(diagnostic!.observedFailure!)
    expect(alert).toHaveTextContent(diagnostic!.summary)
    expect(alert).toHaveTextContent(diagnostic!.explanation)
    expect(screen.getByText('Recommended action:').closest('p')).toHaveTextContent(
      diagnostic!.guidance,
    )
    expect(alert).toHaveTextContent('Device result code: 40')
    expect(screen.getAllByText(diagnostic!.summary)).toHaveLength(1)
    expect(screen.getAllByText(diagnostic!.guidance)).toHaveLength(1)
    expect(screen.getByText('Technical evidence')).toBeInTheDocument()
    expect(
      alert.compareDocumentPosition(screen.getByText('Technical evidence')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('prominently distinguishes a confirmed receipt with a failed writeback', () => {
    const diagnostic = {
      ...safeDiagnostic(fixtures.invoiceRequestDiagnostic)!,
      category: 'writeback' as const,
      fiscalOutcome: 'confirmed' as const,
      writebackState: 'failed' as const,
      observedFailure: 'The Zoho Books update failed after receipt confirmation.',
    }
    render(<FailureDiagnostic diagnostic={diagnostic} prominent />)
    expect(screen.getByRole('alert')).toHaveTextContent('WRITEBACK FAILED — RECEIPT CONFIRMED')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Use the existing writeback recovery procedure; do not repeat physical fiscalization.',
    )
  })

  it('shows multiple approved validation reasons in the prominent summary', () => {
    const diagnostic = safeDiagnostic(fixtures.explicitSyntheticPinEvidence)
    render(
      <FailureDiagnostic
        diagnostic={diagnostic}
        prominent
        failureState="blocked"
        failureReasons={[
          'Line 2: the recorded VAT treatment is unsupported.',
          'Customer HS-code evidence is missing.',
        ]}
      />,
    )
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('FISCALIZATION BLOCKED')
    expect(alert).toHaveTextContent('Line 2: the recorded VAT treatment is unsupported.')
    expect(alert).toHaveTextContent('Customer HS-code evidence is missing.')
    expect(alert).toHaveTextContent(diagnostic!.summary)
  })

  it('shows a failure-reason unavailable message when status says failed without details', () => {
    render(<FailureDiagnostic prominent failureState="failed" />)
    expect(screen.getByRole('alert')).toHaveTextContent('FISCALIZATION FAILED')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Fiscalization failed, but the Middleware did not provide a failure reason.',
    )
  })

  it('shows reconciliation state and recorded error without calling it a confirmed failure', () => {
    render(
      <FailureDiagnostic
        prominent
        failureState="reconciliation"
        statusOnlyMessage="Receipt outcome remains uncertain."
        failureReasons={['device_rejection_40: ZFPLabServer command failed with result code 40.']}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('FISCALIZATION REQUIRES RECONCILIATION')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'device_rejection_40: ZFPLabServer command failed with result code 40.',
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Receipt outcome remains uncertain.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('FISCALIZATION FAILED')
    expect(screen.getByRole('alert')).not.toHaveTextContent(/retry|resubmit/i)
  })

  it('shows pending explanation without a failure heading', () => {
    render(
      <FailureDiagnostic
        prominent
        statusOnlyMessage="Fiscalization is pending. No execution attempt or failure reason has been recorded."
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'Fiscalization is pending. No execution attempt or failure reason has been recorded.',
    )
    expect(screen.queryByText('FISCALIZATION FAILED')).not.toBeInTheDocument()
  })

  it('redacts unsafe text supplied for a prominent or neutral evidence summary', () => {
    render(
      <FailureDiagnostic
        statusOnlyMessage="Reconciliation required."
        failureReasons={['Bearer synthetic-secret-token', 'device_rejection_40']}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Reconciliation required.')
    expect(screen.getByRole('status')).toHaveTextContent('device_rejection_40')
    expect(screen.getByRole('status')).not.toHaveTextContent('synthetic-secret-token')
    expect(screen.getByRole('status')).not.toHaveTextContent('[redacted]')
  })
})
