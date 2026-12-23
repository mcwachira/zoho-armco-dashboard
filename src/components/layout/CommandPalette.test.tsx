// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as demoData from '@/mocks/data'
import { DemoDataProvider } from '@/mocks/demo-data-context'
import { apiRecordDocumentPath, CommandPalette } from './CommandPalette'

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function CurrentPath() {
  const location = useLocation()
  return (
    <output aria-label="Current route">
      {location.pathname}
      {location.search}
    </output>
  )
}

function renderPalette(props: { allowDemoRecords?: boolean; allowApiRecords?: boolean } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/overview']}>
        <DemoDataProvider value={demoData}>
          <CommandPalette {...props} />
          <CurrentPath />
        </DemoDataProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CommandPalette', () => {
  it.each(['Control', 'Meta'] as const)('opens with %s+K', async (modifier) => {
    const user = userEvent.setup()
    renderPalette()

    await user.keyboard(`{${modifier}>}k{/${modifier}}`)

    expect(await screen.findByRole('dialog', { name: 'Dashboard search' })).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Search pages and demo transactions' }),
      ).toHaveFocus(),
    )
  })

  it('finds a demo record by CU receipt number and navigates when selected', async () => {
    const user = userEvent.setup()
    renderPalette()

    await user.keyboard('{Control>}k{/Control}')
    const search = await screen.findByRole('combobox', {
      name: 'Search pages and demo transactions',
    })
    await user.type(search, 'CU-004821')

    const result = await screen.findByRole('option', { name: /INV-2026-0482/ })
    expect(screen.getByText('DEMO DATA')).toBeInTheDocument()
    expect(result).toHaveTextContent('Mara Holdings Ltd')

    await user.click(result)

    await waitFor(() =>
      expect(screen.getByLabelText('Current route')).toHaveTextContent('/fiscalization'),
    )
  })

  it('maps searched API records to their canonical business document route', () => {
    expect(
      apiRecordDocumentPath({
        documentType: 'invoice',
        zohoDocumentId: '1462401000021687350',
      }),
    ).toBe('/invoices?id=1462401000021687350')
    expect(
      apiRecordDocumentPath({
        documentType: 'credit_note',
        zohoDocumentId: '1462401000024295095',
      }),
    ).toBe('/credit-notes?id=1462401000024295095')
  })
})
