// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ZohoBooksLink } from './ZohoBooksLink'

afterEach(cleanup)

it.each([
  ['invoice', 'invoices'],
  ['credit_note', 'creditnotes'],
] as const)('opens the original %s in the Amarco organization in a new tab', (kind, module) => {
  const zohoDocumentId = '903000000000072369'
  render(<ZohoBooksLink kind={kind} zohoDocumentId={zohoDocumentId} />)

  const link = screen.getByRole('link', { name: 'Open in Books' })
  expect(link).toHaveTextContent('Open in Books')
  expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(link).toHaveAttribute(
    'href',
    `https://books.zoho.com/app/941141787#/${module}/${zohoDocumentId}`,
  )
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
})

it('isolates the external link from actions on its parent row', () => {
  const onClick = vi.fn()
  const onKeyDown = vi.fn()
  render(
    <div onClick={onClick} onKeyDown={onKeyDown}>
      <ZohoBooksLink kind="invoice" zohoDocumentId="903000000000072369" />
    </div>,
  )

  const link = screen.getByRole('link', { name: 'Open in Books' })
  link.addEventListener('click', (event) => event.preventDefault(), { once: true })
  fireEvent.keyDown(link, { key: 'Enter' })
  fireEvent.click(link)

  expect(onClick).not.toHaveBeenCalled()
  expect(onKeyDown).not.toHaveBeenCalled()
})

it.each([undefined, null, '', 'INV-0042', '9f62ec08-0834-4cac-9af4-b5254a5ca849'])(
  'omits the link when a valid Zoho document ID is unavailable (%s)',
  (zohoDocumentId) => {
    render(<ZohoBooksLink kind="invoice" zohoDocumentId={zohoDocumentId} />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  },
)
