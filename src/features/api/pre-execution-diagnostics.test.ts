import { describe, expect, it } from 'vitest'
import { parsePreExecutionDiagnostics } from './pre-execution-diagnostics.js'

const confirmedPlanBlockerMessage =
  'Fiscalization was blocked before device contact. Blockers: execution_plan_unavailable. Plan diagnostics: invoice.lines[0].vatClass: Zoho line tax metadata is unsupported or does not establish a device-supported Kenyan VAT treatment.; invoice.customerHsCode: Customer requires a KRA HS code for its VAT treatment.. No device attempt was created.'

describe('parsePreExecutionDiagnostics', () => {
  it('parses the confirmed execution-plan blocker and separate VAT and HS-code evidence', () => {
    expect(parsePreExecutionDiagnostics(confirmedPlanBlockerMessage)).toEqual({
      blockerCodes: ['execution_plan_unavailable'],
      diagnostics: [
        {
          fieldPath: 'invoice.lines[0].vatClass',
          message:
            'Zoho line tax metadata is unsupported or does not establish a device-supported Kenyan VAT treatment.',
        },
        {
          fieldPath: 'invoice.customerHsCode',
          message: 'Customer requires a KRA HS code for its VAT treatment.',
        },
      ],
    })
  })

  it('preserves a bounded message unchanged when framing is unknown or malformed', () => {
    for (const message of [
      'PRE_EXECUTION_BLOCKED: execution_plan_unavailable; invoice.lines[0].vatClass: unsupported',
      confirmedPlanBlockerMessage.replace(
        'invoice.customerHsCode: Customer requires a KRA HS code for its VAT treatment.',
        `x${'x'.repeat(321)}`,
      ),
      confirmedPlanBlockerMessage.replace(
        'No device attempt was created.',
        'Device attempt status unknown.',
      ),
    ]) {
      expect(parsePreExecutionDiagnostics(message)).toEqual({
        blockerCodes: [],
        diagnostics: [],
        fallbackMessage: message,
      })
    }
  })

  it('only treats semicolons followed by constrained invoice field paths as separators', () => {
    const message = confirmedPlanBlockerMessage.replace(
      '; invoice.customerHsCode:',
      '; unknown.path:',
    )
    expect(parsePreExecutionDiagnostics(message)).toEqual({
      blockerCodes: ['execution_plan_unavailable'],
      diagnostics: [
        {
          fieldPath: 'invoice.lines[0].vatClass',
          message:
            'Zoho line tax metadata is unsupported or does not establish a device-supported Kenyan VAT treatment.; unknown.path: Customer requires a KRA HS code for its VAT treatment.',
        },
      ],
    })
  })

  it('falls back rather than partially parsing messages with too many entries', () => {
    const entries = Array.from(
      { length: 13 },
      (_, index) => `invoice.lines[${index}].vatClass: Recorded validation detail ${index}.`,
    )
    const message = `${confirmedPlanBlockerMessage.slice(0, confirmedPlanBlockerMessage.indexOf('invoice.lines'))}${entries.join('; ')}. No device attempt was created.`
    expect(parsePreExecutionDiagnostics(message)).toEqual({
      blockerCodes: [],
      diagnostics: [],
      fallbackMessage: message,
    })
  })

  it('rejects unsafe or unbounded messages without returning them as fallback', () => {
    expect(parsePreExecutionDiagnostics(`Bearer synthetic-secret-token`)).toEqual({
      blockerCodes: [],
      diagnostics: [],
    })
    expect(parsePreExecutionDiagnostics('x'.repeat(8193))).toEqual({
      blockerCodes: [],
      diagnostics: [],
    })
    expect(parsePreExecutionDiagnostics(null)).toEqual({
      blockerCodes: [],
      diagnostics: [],
    })
  })
})
