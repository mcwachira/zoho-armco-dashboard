import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const preferenceKey = 'zoho-dashboard:theme'
const lightMedia = '(prefers-color-scheme: light)'

type Theme = 'light' | 'dark'

function readPreference(): Theme | null {
  try {
    const stored = window.localStorage.getItem(preferenceKey)
    return stored === 'dark' || stored === 'light' ? stored : null
  } catch {
    return null
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.(lightMedia).matches ? 'light' : 'dark'
}

export function useDashboardTheme() {
  const [preference, setPreference] = useState(readPreference)
  const [system, setSystem] = useState(systemTheme)
  const theme = preference ?? system

  useEffect(() => {
    const media = window.matchMedia?.(lightMedia)
    const handleChange = (event: MediaQueryListEvent) => setSystem(event.matches ? 'light' : 'dark')
    media?.addEventListener?.('change', handleChange)
    return () => media?.removeEventListener?.('change', handleChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#f0f3f6' : '#0b0d10')
  }, [theme])

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light'
    setPreference(next)
    try {
      window.localStorage.setItem(preferenceKey, next)
    } catch {
      // Keep the selection for this session if storage is unavailable.
    }
  }

  return { theme, toggleTheme }
}

export function ThemeToggle({ theme, toggleTheme }: ReturnType<typeof useDashboardTheme>) {
  const label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'
  const Icon = theme === 'light' ? Moon : Sun
  return (
    <button
      type="button"
      className="button secondary theme-toggle"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      <Icon size={16} aria-hidden="true" />
      <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
    </button>
  )
}
