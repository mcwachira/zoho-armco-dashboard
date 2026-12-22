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
  it('preserves the structured unknown-cause outcome and numeric device result', async () => {
    const diagnostic = safeDiagnostic(fixtures.invoiceRequestDiagnostic)
    render(<FailureDiagnostic diagnostic={diagnostic} />)
    expect(screen.getByText(diagnostic!.summary)).toBeVisible()
    expect(screen.getByText(diagnostic!.explanation)).toBeVisible()
    expect(screen.getByText('Recommended action:').closest('p')).toHaveTextContent(
      diagnostic!.guidance,
    )
    expect(screen.getByText('Category').nextElementSibling).toHaveTextContent('Device rejection')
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
    expect(screen.getByText('Category').nextElementSibling).toHaveTextContent(label)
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
    expect(screen.getByText('Fiscalization was blocked before device execution.')).toBeVisible()
    expect(screen.getByText('No physical attempt is recorded for this request.')).toBeVisible()
    expect(screen.getByText('Receipt issuance is not confirmed by this diagnostic.')).toBeVisible()
    expect(
      screen.getByText('The detailed pre-execution blocker reason is unavailable here.'),
    ).toBeVisible()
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
    expect(
      screen.getByText(
        (_text, element) =>
          element?.tagName === 'P' &&
          element.textContent?.includes('Synthetic bounded Middleware plan diagnostic text.') ===
            true,
      ),
    ).toBeVisible()
    expect(
      screen.queryByText('The detailed pre-execution blocker reason is unavailable here.'),
    ).not.toBeInTheDocument()
  })
})
