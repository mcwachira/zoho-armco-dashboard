import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import './dashboard-tour.css'

const pageHeading = 'main.page-wrap .page-heading h1'
const steps = [
  {
    title: 'Welcome to the Dashboard',
    target: '.topbar .crumb',
    description:
      'Use the workspace to follow invoices and credit notes from fiscalization through Zoho writeback. This tour only opens Dashboard pages.',
  },
  {
    title: 'Overview',
    path: '/overview',
    description: 'See recent fiscalization activity and use the date range to change the overview.',
  },
  {
    title: 'Service and device health',
    path: '/health',
    description:
      'Check whether the connected services are responding. Open G03 Device to check the fiscal device and its current receipt state.',
  },
  {
    title: 'Invoices',
    path: '/invoices',
    description:
      'Find an invoice and open its document details. Fiscalization records the transaction on the fiscal device and produces receipt evidence.',
  },
  {
    title: 'Credit notes',
    path: '/credit-notes',
    description:
      'Find a credit note in its own register. Use Open in Zoho Books on a linked document to see the original in a new tab.',
  },
  {
    title: 'Requests and execution history',
    path: '/requests',
    description:
      'Open a request to see attempts and receipt evidence. Transmission tracks whether the fiscal data reached the tax authority.',
  },
  {
    title: 'Reconciliation',
    path: '/reconciliation',
    description:
      'Reconcile checks an existing attempt for authoritative receipt evidence. It can recover a receipt for Zoho writeback without issuing another receipt.',
  },
  {
    title: 'Zoho writeback',
    path: '/writeback',
    description:
      'Writeback saves confirmed fiscal information to the original Zoho document. Check this page for pending or failed writebacks.',
  },
  {
    title: 'Operational logs',
    path: '/events',
    target: '#operational-logs h2',
    description:
      'Filter Middleware and Gateway logs by service, severity or time. View Logs on an execution opens the log viewer with document filters.',
  },
  {
    title: 'Monitoring',
    path: '/monitoring',
    description: 'Review operational activity and follow issues that may need attention.',
  },
  {
    title: 'Settings and help',
    path: '/settings',
    description:
      'Check your session and connection in Settings. Use Start Dashboard Tour in the user menu to replay this guide.',
  },
]

const browserOutcomes = new Map<string, 'completed' | 'dismissed'>()

function readOutcome(key: string) {
  try {
    return browserOutcomes.get(key) ?? window.localStorage.getItem(key)
  } catch {
    return browserOutcomes.get(key)
  }
}

function saveOutcome(key: string, outcome: 'completed' | 'dismissed') {
  try {
    window.localStorage.setItem(key, outcome)
    browserOutcomes.delete(key)
  } catch {
    browserOutcomes.set(key, outcome)
  }
}

export interface DashboardTourControls {
  start: () => void
}

export function DashboardTour({ email, ref }: { email: string; ref: Ref<DashboardTourControls> }) {
  const preferenceKey = `zoho-dashboard:tour:v1:${email.trim().toLowerCase()}`
  const [index, setIndex] = useState<number | null>(() => {
    const outcome = readOutcome(preferenceKey)
    return outcome !== 'completed' && outcome !== 'dismissed' ? 0 : null
  })
  const navigate = useNavigate()
  const location = useLocation()
  const card = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const step = index === null ? null : steps[index]

  useImperativeHandle(ref, () => ({
    start: () => {
      setIndex(0)
      heading.current?.focus({ preventScroll: true })
    },
  }))

  useEffect(() => {
    if (!step || (step.path && step.path !== location.pathname)) return
    const specificTarget = step.target ? document.querySelector(step.target) : null
    const target = specificTarget ?? document.querySelector(pageHeading)
    target?.classList.add('dashboard-tour-target')
    if (specificTarget && step.path) specificTarget.scrollIntoView?.({ block: 'start' })
    return () => target?.classList.remove('dashboard-tour-target')
  }, [step, location.pathname])

  useEffect(() => {
    if (step) heading.current?.focus({ preventScroll: true })
  }, [step])

  if (index === null || !step) return null

  const go = (next: number) => {
    const path = steps[next].path
    if (path && path !== location.pathname) void navigate(path)
    setIndex(next)
  }
  const close = (outcome: 'completed' | 'dismissed') => {
    saveOutcome(preferenceKey, outcome)
    if (card.current?.contains(document.activeElement)) {
      document.querySelector<HTMLElement>('[aria-label="Open user menu"]')?.focus()
    }
    setIndex(null)
  }
  const last = index === steps.length - 1

  return (
    <section
      ref={card}
      className="dashboard-tour"
      aria-labelledby="dashboard-tour-title"
      role="region"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close('dismissed')
        }
        if (event.key === 'ArrowLeft' && index > 0) {
          event.preventDefault()
          go(index - 1)
        }
        if (event.key === 'ArrowRight' && !last) {
          event.preventDefault()
          go(index + 1)
        }
      }}
    >
      <div className="dashboard-tour-header">
        <span>
          Step {index + 1} of {steps.length}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Dismiss dashboard tour"
          onClick={() => close('dismissed')}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <h2
        ref={heading}
        id="dashboard-tour-title"
        tabIndex={-1}
        aria-describedby="dashboard-tour-description"
      >
        {step.title}
      </h2>
      <p id="dashboard-tour-description">{step.description}</p>
      <div className="dashboard-tour-actions">
        <button type="button" className="button secondary" onClick={() => close('dismissed')}>
          Skip
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="button primary"
          onClick={() => (last ? close('completed') : go(index + 1))}
        >
          {last ? 'Finish' : 'Next'}
        </button>
      </div>
    </section>
  )
}
