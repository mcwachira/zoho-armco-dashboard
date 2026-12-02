// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardTour, type DashboardTourControls } from './DashboardTour'

const email = 'operator@example.test'
const preferenceKey = 'zoho-dashboard:tour:v1:operator@example.test'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function mountTour(userEmail = email) {
  const operation = vi.fn()

  function Workspace() {
    const controls = useRef<DashboardTourControls>(null)
    return (
      <>
        <header className="topbar">
          <span className="crumb">Workspace</span>
          <button type="button" onClick={() => controls.current?.start()}>
            Start Dashboard Tour
          </button>
        </header>
        <main className="page-wrap">
          <div className="page-heading">
            <Routes>
              <Route path="/overview" element={<h1>Dashboard overview</h1>} />
              <Route path="/events" element={<h1>System events</h1>} />
            </Routes>
          </div>
          <button type="button" onClick={operation}>
            Reconcile
          </button>
        </main>
        <DashboardTour email={userEmail} ref={controls} />
      </>
    )
  }

  return {
    ...render(
      <MemoryRouter initialEntries={['/overview']}>
        <Workspace />
      </MemoryRouter>,
    ),
    operation,
    user: userEvent.setup(),
  }
}

const tour = () => screen.getByRole('region', { name: /./ })
const control = (name: string) => within(tour()).getByRole('button', { name })

describe('Dashboard tour', () => {
  it('starts on first visit, highlights real elements, and navigates with keyboard and buttons', async () => {
    const { user } = mountTour()
    expect(tour()).toHaveAccessibleName('Welcome to the Dashboard')
    expect(screen.getByText('Workspace')).toHaveClass('dashboard-tour-target')
    expect(control('Previous')).toBeDisabled()
    await user.keyboard('{ArrowRight}')
    expect(tour()).toHaveAccessibleName('Overview')
    expect(screen.getByRole('heading', { name: 'Dashboard overview' })).toHaveClass(
      'dashboard-tour-target',
    )
    await user.click(control('Previous'))
    expect(tour()).toHaveAccessibleName('Welcome to the Dashboard')
  })

  it('finishes through missing targets, navigates to System events, and never invokes recovery', async () => {
    const { user, operation, unmount } = mountTour()
    while (within(tour()).queryByRole('button', { name: 'Next' })) {
      await user.click(control('Next'))
      if (within(tour()).queryByRole('heading', { name: 'Operational logs' })) {
        expect(screen.getByRole('heading', { name: 'System events' })).toHaveClass(
          'dashboard-tour-target',
        )
      }
    }
    await user.click(control('Finish'))
    expect(operation).not.toHaveBeenCalled()
    expect(localStorage.getItem(preferenceKey)).toBe('completed')
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    unmount()
    mountTour('Operator@Example.Test')
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('persists skip per user, permits manual replay, and dismisses with Escape', async () => {
    const first = mountTour()
    await first.user.click(control('Skip'))
    expect(localStorage.getItem(preferenceKey)).toBe('dismissed')
    first.unmount()

    const second = mountTour()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    await second.user.click(screen.getByRole('button', { name: 'Start Dashboard Tour' }))
    expect(tour()).toHaveAccessibleName('Welcome to the Dashboard')
    await second.user.keyboard('{Escape}')
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    second.unmount()

    mountTour('other@example.test')
    expect(tour()).toHaveAccessibleName('Welcome to the Dashboard')
  })
})
