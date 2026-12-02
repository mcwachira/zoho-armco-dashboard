// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ThemeToggle, useDashboardTheme } from './ThemeToggle'

const key = 'zoho-dashboard:theme'

function ThemeControl() {
  return <ThemeToggle {...useDashboardTheme()} />
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.unstubAllGlobals()
})

function systemPrefersLight(matches: boolean) {
  let listener: ((event: MediaQueryListEvent) => void) | undefined
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches,
      addEventListener: (_event: string, update: typeof listener) => (listener = update),
      removeEventListener: vi.fn(),
    })),
  )
  return (light: boolean) => act(() => listener?.({ matches: light } as MediaQueryListEvent))
}

describe('Dashboard appearance', () => {
  it('follows system changes before a manual selection', () => {
    const updateSystem = systemPrefersLight(true)
    render(<ThemeControl />)
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible()
    expect(localStorage.getItem(key)).toBeNull()

    updateSystem(false)
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  })

  it('toggles with the keyboard and restores the selection after remount', async () => {
    const updateSystem = systemPrefersLight(false)
    const user = userEvent.setup()
    const view = render(<ThemeControl />)
    await user.tab()
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem(key)).toBe('light')

    updateSystem(false)
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    view.unmount()
    render(<ThemeControl />)
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible()
  })

  it('falls back to dark when system preferences are unavailable', () => {
    vi.stubGlobal('matchMedia', undefined)
    localStorage.setItem(key, 'invalid')
    render(<ThemeControl />)
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  })
})
