// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ZohoBooksLink } from './ZohoBooksLink'

afterEach(cleanup)

it.each([
  ['invoice', 'invoices'],
  ['credit_note', 'creditnotes'],
] as const)('opens the original %s in the Amarco organization in a new tab', (kind, module) => {
  const zohoDocumentId = '903000000000072369'
  render(<ZohoBooksLink kind={kind} zohoDocumentId={zohoDocumentId} iconOnly />)

  const link = screen.getByRole('link', { name: 'Open in Zoho Books' })
  expect(link).toHaveAttribute(
    'href',
    `https://books.zoho.com/app/941141787#/${module}/${zohoDocumentId}`,
  )
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
})

it.each([undefined, null, '', 'INV-0042', '9f62ec08-0834-4cac-9af4-b5254a5ca849'])(
  'omits the link when a valid Zoho document ID is unavailable (%s)',
  (zohoDocumentId) => {
    render(<ZohoBooksLink kind="invoice" zohoDocumentId={zohoDocumentId} />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  },
)
