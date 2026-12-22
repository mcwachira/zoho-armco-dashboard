import { spawn } from 'node:child_process'
import { Buffer } from 'node:buffer'
import { log } from 'node:console'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import path from 'node:path'
import { tmpdir } from 'node:os'
import process from 'node:process'
import { clearTimeout, setTimeout } from 'node:timers'
import { fileURLToPath, URL } from 'node:url'

const { fetch, WebSocket } = globalThis

// Local, explicitly labeled fixture verification only. No provider/device APIs.
const root = fileURLToPath(new URL('../', import.meta.url))
const artifactDirectory = await mkdtemp(path.join(tmpdir(), 'dashboard-browser-'))
// mkdtemp cannot append a suffix, so use a nested ignored output directory.
const output = path.join(artifactDirectory, 'artifacts.tmp')
await mkdir(output)
const profile = path.join(output, 'edge-profile')
const processes = []
const failures = []
const checks = []
const exceptions = []
const apiRequests = []
let socket
let evaluateBrowser
let screenshotBrowser

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  await new Promise((resolve) => server.close(resolve))
  return address.port
}

async function until(operation, label, timeout = 45_000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    try {
      const result = await operation()
      if (result) return result
    } catch {
      // Startup/navigation may temporarily reset the connection.
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Timed out: ' + label)
}

function record(name, passed, detail) {
  checks.push({ name, passed, detail })
  log(JSON.stringify({ check: name, passed }))
  if (!passed) failures.push(name)
}

try {
  const vitePort = await freePort()
  const browserPort = await freePort()
  const origin = `http://127.0.0.1:${vitePort}`
  const vite = spawn(
    process.execPath,
    [
      path.join(root, 'node_modules/vite/bin/vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      String(vitePort),
      '--strictPort',
      '--configLoader',
      'native',
    ],
    {
      cwd: root,
      env: { ...process.env, VITE_DATA_MODE: 'mock', VITE_AUTH_MODE: 'development-mock' },
      windowsHide: true,
      stdio: 'ignore',
    },
  )
  processes.push(vite)
  await until(async () => (await fetch(origin)).ok, 'local Vite startup')

  const edge = spawn(
    process.platform === 'linux'
      ? '/usr/bin/chromium'
      : 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    [
      '--headless=new',
      '--disable-gpu',
      '--no-proxy-server',
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${browserPort}`,
      '--remote-debugging-address=127.0.0.1',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { cwd: root, windowsHide: true, stdio: 'ignore' },
  )
  processes.push(edge)
  const page = await until(async () => {
    const pages = await (await fetch(`http://127.0.0.1:${browserPort}/json/list`)).json()
    return pages.find((item) => item.type === 'page' && item.webSocketDebuggerUrl)
  }, 'Edge debugging endpoint')

  socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const request = pending.get(message.id)
      if (!request) return
      pending.delete(message.id)
      clearTimeout(request.timer)
      if (message.error) request.reject(new Error(message.error.message))
      else request.resolve(message.result)
    }
    if (message.method === 'Runtime.exceptionThrown')
      exceptions.push(message.params.exceptionDetails.text)
    if (message.method === 'Network.requestWillBeSent') {
      const url = new URL(message.params.request.url)
      if (url.pathname.startsWith('/api/')) apiRequests.push(url.pathname)
    }
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++nextId
      const timer = setTimeout(
        () => {
          pending.delete(id)
          reject(new Error('CDP timeout: ' + method))
        },
        method === 'Page.navigate' ? 45_000 : 15_000,
      )
      pending.set(id, { resolve, reject, timer })
      socket.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
    return result.result.value
  }
  const ready = (expression, label) => until(() => evaluate(expression), label)
  const screenshot = async (name) => {
    const capture = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    })
    await writeFile(path.join(output, name + '.png'), Buffer.from(capture.data, 'base64'))
  }
  evaluateBrowser = evaluate
  screenshotBrowser = screenshot
  const layout = async (name) => {
    const measurements = await evaluate(
      `({width:innerWidth, documentWidth:document.documentElement.scrollWidth, h1:document.querySelector('h1')?.textContent, nav:getComputedStyle(document.querySelector('#dashboard-navigation')).visibility})`,
    )
    record(name, measurements.documentWidth <= measurements.width + 1, measurements)
  }
  const navigate = async (route, heading) => {
    await send('Page.navigate', { url: origin + route })
    await ready(
      `document.querySelector('h1')?.textContent.includes(${JSON.stringify(heading)})`,
      route,
    )
  }
  const verifyTheme = async (theme, viewport, pageName) => {
    const current = await evaluate('document.documentElement.dataset.theme')
    if (current !== theme) {
      await evaluate("document.querySelector('.theme-toggle')?.click()")
      await ready(
        `document.documentElement.dataset.theme === ${JSON.stringify(theme)}`,
        `${viewport} ${pageName} ${theme} theme`,
      )
    }
    record(
      `${viewport} ${pageName} renders in ${theme} theme`,
      await evaluate(`document.documentElement.dataset.theme === ${JSON.stringify(theme)}`),
    )
    await layout(`${viewport} ${pageName} ${theme} layout`)
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await navigate('/login', 'Fiscal operations')
  record(
    'Browser title and application metadata use ZohoArmco',
    await evaluate(
      `document.title === 'ZohoArmco Dashboard' && document.querySelector('meta[name="application-name"]')?.content === 'ZohoArmco' && document.querySelector('meta[name="description"]')?.content.startsWith('ZohoArmco Dashboard') === true`,
    ),
  )
  record(
    'Login wordmark uses ZohoArmco',
    await evaluate(
      `document.querySelector('.login-brand strong')?.textContent.replace(/\\s+/g, '') === 'ZohoArmco'`,
    ),
  )
  await screenshot('desktop-login')
  await navigate('/overview', 'Overview')
  await ready(
    `document.body.innerText.toUpperCase().includes('FISCALIZATION REQUESTS')`,
    'fixture overview',
  )
  record(
    'Overview explicitly labels demo data',
    await evaluate(`document.body.innerText.toUpperCase().includes('DEMO')`),
  )
  record(
    'Sidebar wordmark and footer use ZohoArmco Dashboard',
    await evaluate(
      `document.querySelector('#dashboard-navigation .brand strong')?.textContent.replace(/\\s+/g, '') === 'ZohoArmco' && document.querySelector('.footer')?.textContent.includes('ZohoArmco Dashboard') === true`,
    ),
  )
  await evaluate(`document.querySelector('[aria-label="Collapse sidebar"]').click()`)
  await ready(
    `document.querySelector('#dashboard-navigation').classList.contains('collapsed')`,
    'collapsed sidebar branding',
  )
  record(
    'Collapsed sidebar retains the accessible ZohoArmco brand mark',
    await evaluate(
      `getComputedStyle(document.querySelector('#dashboard-navigation .brand-mark')).display !== 'none' && document.querySelector('#dashboard-navigation .brand-mark')?.textContent.includes('ZohoArmco Dashboard') === true`,
    ),
  )
  await evaluate(`document.querySelector('[aria-label="Expand sidebar"]').click()`)
  await ready(
    `!document.querySelector('#dashboard-navigation').classList.contains('collapsed')`,
    'expanded sidebar branding',
  )
  await layout('Desktop overview has no page horizontal overflow')
  await screenshot('desktop-overview')

  await navigate('/fiscalization-queue', 'Fiscalization Queue')
  record(
    'Desktop queue page keeps demo monitoring unavailable and legacy coverage visible',
    await evaluate(
      `document.body.innerText.includes('Queue monitoring is unavailable in demo mode.') && document.body.innerText.includes('Some legacy requests may not appear here.')`,
    ),
  )
  await layout('Desktop fiscalization queue has no page horizontal overflow')
  await screenshot('desktop-fiscalization-queue-unavailable')

  await evaluate(
    `document.querySelector('nav[aria-label="Main navigation"] a[href="/requests"]').click()`,
  )
  await ready(
    `document.querySelector('h1')?.textContent.includes('Fiscalization requests') && document.querySelectorAll('tbody tr').length > 0`,
    'request navigation and fixtures',
  )
  record('Desktop request navigation renders fixture rows', true)
  await layout('Desktop request table scroll stays contained')
  await screenshot('desktop-requests')
  await evaluate(`document.querySelector('tbody tr button').click()`)
  await ready(
    `document.querySelector('[role="dialog"]') && document.body.innerText.includes('demo-invoice-1001')`,
    'request drawer',
  )
  record('Request detail opens from fixture row', true)
  await verifyTheme('light', 'Desktop', 'invoice request detail')
  await screenshot('desktop-invoice-detail-light')
  await verifyTheme('dark', 'Desktop', 'invoice request detail')
  await screenshot('desktop-invoice-detail-dark')
  await screenshot('desktop-request-detail')
  await evaluate(
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))",
  )
  await ready(`!document.querySelector('[role="dialog"]')`, 'request drawer escape')
  record('Escape closes request details', true)

  await navigate('/requests?kind=credit_note', 'Fiscalization requests')
  await ready(
    `document.body.innerText.includes('DEMO-CN-2001')`,
    'credit-note request fixture rows',
  )
  await evaluate(`document.querySelector('tbody tr button').click()`)
  await ready(
    `document.querySelector('[role="dialog"]') && document.body.innerText.includes('demo-credit-note-2001')`,
    'credit-note request drawer',
  )
  await verifyTheme('light', 'Desktop', 'credit-note request detail')
  await screenshot('desktop-credit-note-detail-light')
  await verifyTheme('dark', 'Desktop', 'credit-note request detail')
  await screenshot('desktop-credit-note-detail-dark')
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  })
  await ready(`!document.querySelector('[role="dialog"]')`, 'credit-note request drawer escape')

  await navigate('/events', 'Derived operational events')
  await ready(
    `document.body.innerText.includes('Middleware and Gateway logs')`,
    'desktop operational logs viewer',
  )
  await verifyTheme('light', 'Desktop', 'operational logs')
  await screenshot('desktop-operational-logs-light')
  await verifyTheme('dark', 'Desktop', 'operational logs')
  await screenshot('desktop-operational-logs-dark')

  await navigate('/settings', 'Settings')
  await verifyTheme('light', 'Desktop', 'settings')
  await screenshot('desktop-settings')

  await navigate('/invoices', 'Invoice register')
  await ready(
    `document.body.innerText.includes('Sample documents are not substituted.')`,
    'document demo unavailability',
  )
  record('Invoice register truthfully reports live-data unavailability in demo', true)
  await layout('Desktop invoice register has no page horizontal overflow')
  await screenshot('desktop-invoices-unavailable')
  await navigate('/invoices?id=fixture-invoice-42', 'Invoice detail')
  record(
    'Invoice detail truthfully reports live-data unavailability in demo',
    await evaluate(`document.body.innerText.includes('Sample documents are not substituted.')`),
  )

  await evaluate(`document.querySelector('[aria-label="Collapse sidebar"]').click()`)
  await ready(
    `document.querySelector('#dashboard-navigation').classList.contains('collapsed')`,
    'desktop collapse',
  )
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await evaluate(`document.querySelector('[aria-label="Open navigation"]').click()`)
  await ready(
    `document.querySelector('[aria-label="Open navigation"]').getAttribute('aria-expanded') === 'true'`,
    'mobile menu after desktop collapse',
  )
  await ready(
    `Math.abs(document.querySelector('#dashboard-navigation').getBoundingClientRect().left) < 1`,
    'expanded mobile sidebar settles onscreen',
  )
  record(
    'Mobile menu expands a previously collapsed desktop sidebar',
    await evaluate(
      `!document.querySelector('#dashboard-navigation').classList.contains('collapsed') && document.querySelector('#dashboard-navigation').getBoundingClientRect().width > 200 && Math.abs(document.querySelector('#dashboard-navigation').getBoundingClientRect().left) < 1`,
    ),
  )
  await evaluate(`document.querySelector('#dashboard-navigation a[href="/settings"]').click()`)
  await ready(
    `document.querySelector('h1')?.textContent.includes('Settings') && document.querySelector('[aria-label="Open navigation"]').getAttribute('aria-expanded') === 'false'`,
    'mobile settings navigation',
  )
  record('Choosing Settings closes mobile navigation', true)
  await layout('Mobile Settings has no page horizontal overflow')
  await verifyTheme('light', 'Mobile', 'settings')
  await screenshot('mobile-settings')
  await navigate('/fiscalization-queue', 'Fiscalization Queue')
  record(
    'Mobile queue page keeps demo monitoring unavailable and coverage visible',
    await evaluate(
      `document.body.innerText.includes('Queue monitoring is unavailable in demo mode.') && document.body.innerText.includes('Some legacy requests may not appear here.')`,
    ),
  )
  await layout('Mobile fiscalization queue has no page horizontal overflow')
  await screenshot('mobile-fiscalization-queue-unavailable')
  await navigate('/overview', 'Overview')
  await ready(
    `document.body.innerText.toUpperCase().includes('FISCALIZATION REQUESTS')`,
    'mobile fixture overview',
  )
  await layout('Mobile overview has no page horizontal overflow')
  record(
    'Mobile closed navigation is hidden',
    await evaluate(
      `getComputedStyle(document.querySelector('#dashboard-navigation')).visibility === 'hidden'`,
    ),
  )
  await screenshot('mobile-overview')
  await evaluate(`document.querySelector('[aria-label="Open navigation"]').click()`)
  await ready(
    `document.querySelector('[aria-label="Open navigation"]').getAttribute('aria-expanded') === 'true'`,
    'mobile menu open',
  )
  await ready(
    `Math.abs(document.querySelector('#dashboard-navigation').getBoundingClientRect().left) < 1`,
    'mobile navigation animation settles onscreen',
  )
  record('Mobile navigation opens with accessible expanded state', true)
  record(
    'Expanded mobile navigation displays ZohoArmco branding',
    await evaluate(
      `document.querySelector('#dashboard-navigation .brand strong')?.textContent.replace(/\\s+/g, '') === 'ZohoArmco'`,
    ),
  )
  await screenshot('mobile-navigation')
  await evaluate(
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))",
  )
  await ready(
    `document.querySelector('[aria-label="Open navigation"]').getAttribute('aria-expanded') === 'false'`,
    'mobile menu close',
  )
  record(
    'Mobile Escape returns focus to menu button',
    await evaluate(`document.activeElement?.getAttribute('aria-label') === 'Open navigation'`),
  )
  await evaluate(`document.querySelector('[aria-label="Open navigation"]').click()`)
  await ready(
    `Math.abs(document.querySelector('#dashboard-navigation').getBoundingClientRect().left) < 1`,
    'mobile navigation settles before request selection',
  )
  await evaluate(
    `document.querySelector('nav[aria-label="Main navigation"] a[href="/requests"]').click()`,
  )
  await ready(
    `document.querySelector('h1')?.textContent.includes('Fiscalization requests') && document.querySelectorAll('tbody tr').length > 0`,
    'mobile request navigation',
  )
  await ready(
    `document.querySelector('[aria-label="Open navigation"]').getAttribute('aria-expanded') === 'false'`,
    'menu closes on navigation',
  )
  record('Mobile request navigation closes menu and renders fixtures', true)
  record(
    'Mobile request scope remains a readable paragraph',
    await evaluate(
      `getComputedStyle(document.querySelector('.request-scope-note')).display === 'block'`,
    ),
  )
  record(
    'Mobile request refresh label remains visible',
    await evaluate(
      `getComputedStyle(document.querySelector('.request-heading button')).fontSize !== '0px'`,
    ),
  )
  await layout('Mobile request table scroll stays contained')
  await screenshot('mobile-requests')
  await evaluate(`document.querySelector('tbody tr button').click()`)
  await ready(
    `document.querySelector('[role="dialog"]') && document.body.innerText.includes('demo-invoice-1001')`,
    'mobile request drawer',
  )
  await verifyTheme('light', 'Mobile', 'invoice request detail')
  await screenshot('mobile-invoice-detail-light')
  await verifyTheme('dark', 'Mobile', 'invoice request detail')
  await screenshot('mobile-invoice-detail-dark')
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  })
  await ready(`!document.querySelector('[role="dialog"]')`, 'mobile request drawer escape')
  await navigate('/requests?kind=credit_note', 'Fiscalization requests')
  await ready(
    `document.body.innerText.includes('DEMO-CN-2001')`,
    'mobile credit-note request fixture rows',
  )
  await evaluate(`document.querySelector('tbody tr button').click()`)
  await ready(
    `document.querySelector('[role="dialog"]') && document.body.innerText.includes('demo-credit-note-2001')`,
    'mobile credit-note request drawer',
  )
  await verifyTheme('light', 'Mobile', 'credit-note request detail')
  await screenshot('mobile-credit-note-detail-light')
  await verifyTheme('dark', 'Mobile', 'credit-note request detail')
  await screenshot('mobile-credit-note-detail-dark')
  await evaluate(
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))",
  )
  await ready(`!document.querySelector('[role="dialog"]')`, 'mobile credit-note drawer escape')
  await navigate('/credit-notes', 'Credit-note register')
  await layout('Mobile credit-note register has no page horizontal overflow')
  await screenshot('mobile-credit-notes-unavailable')
  await navigate('/events', 'Derived operational events')
  await ready(
    `document.body.innerText.includes('Middleware and Gateway logs')`,
    'mobile operational logs viewer',
  )
  await verifyTheme('light', 'Mobile', 'operational logs')
  await verifyTheme('dark', 'Mobile', 'operational logs')
  await navigate('/requests?from=2026-02-30', 'Fiscalization requests')
  await ready(`!!document.querySelector('[role="alert"]')`, 'invalid date alert')
  record(
    'Invalid request date renders actionable error without fixture rows',
    await evaluate(
      `!!document.querySelector('[role="alert"]') && document.querySelectorAll('tbody tr').length === 0`,
    ),
  )
  await screenshot('mobile-invalid-request-date')
  for (const [route, heading] of [
    ['/overview', 'Overview'],
    ['/invoices', 'Invoice register'],
    ['/credit-notes', 'Credit-note register'],
    ['/fiscalization', 'Fiscalization'],
    ['/requests', 'Fiscalization requests'],
    ['/device', 'G03 Device'],
    ['/writeback', 'Writeback'],
    ['/monitoring', 'Monitoring'],
    ['/manual-review', 'Manual review'],
    ['/reconciliation', 'CU/KRA Reconciliation'],
    ['/events', 'Derived operational events'],
    ['/operations', 'Pending operations'],
    ['/health', 'System health'],
    ['/settings', 'Settings'],
  ]) {
    await navigate(route, heading)
    record(`Fixture route ${route} renders its expected heading`, true)
    await layout(`Mobile fixture route ${route} contains page layout`)
    const headingActions = await evaluate(
      `Array.from(document.querySelectorAll('.page-heading .button')).filter(button => button.textContent.trim()).map(button => ({label:button.textContent.trim(),fontSize:parseFloat(getComputedStyle(button).fontSize),width:button.getBoundingClientRect().width}))`,
    )
    record(
      `Mobile fixture route ${route} keeps heading action labels readable`,
      headingActions.every((action) => action.fontSize > 0 && action.width > 20),
      headingActions,
    )
  }
  for (const width of [360, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width <= 768,
    })
    for (const [route, heading] of [
      ['/overview', 'Overview'],
      ['/requests', 'Fiscalization requests'],
      ['/fiscalization-queue', 'Fiscalization Queue'],
      ['/invoices', 'Invoice register'],
    ]) {
      await navigate(route, heading)
      const measurements = await evaluate(
        `(() => {
          const rect = (selector) => {
            const element = document.querySelector(selector)
            if (!element) return null
            const { left, right, width: elementWidth } = element.getBoundingClientRect()
            return { left, right, width: elementWidth }
          }
          const navigation = document.querySelector('#dashboard-navigation')
          return {
            viewport: innerWidth,
            document: document.documentElement.scrollWidth,
            heading: document.querySelector('h1')?.textContent,
            frame: rect('.app-frame'),
            mainColumn: rect('.main-column'),
            topbar: rect('.topbar'),
            page: rect('#dashboard-content'),
            navigationVisible: getComputedStyle(navigation).visibility !== 'hidden',
            navigation: rect('#dashboard-navigation'),
          }
        })()`,
      )
      const withinViewport = (box) =>
        box && box.left >= -1 && box.right <= width + 1 && box.width > 0
      const shellAndPageFit =
        measurements.viewport === width &&
        measurements.document <= width + 1 &&
        withinViewport(measurements.frame) &&
        withinViewport(measurements.mainColumn) &&
        withinViewport(measurements.topbar) &&
        withinViewport(measurements.page) &&
        (!measurements.navigationVisible || withinViewport(measurements.navigation))
      record(
        `${width}px ${route} shell and page fit without horizontal overflow`,
        shellAndPageFit,
        measurements,
      )
    }
  }
  record('No uncaught browser runtime exceptions', exceptions.length === 0, exceptions)
  record('Demo never called an API endpoint', apiRequests.length === 0, apiRequests)
} catch (error) {
  failures.push(error.message)
  if (evaluateBrowser) {
    try {
      const pageState = await evaluateBrowser(
        `({url:location.href,title:document.title,body:document.body?.innerText.slice(0,3000)})`,
      )
      checks.push({ name: 'Failure page diagnostic', passed: false, detail: pageState })
      await screenshotBrowser('failure-page')
    } catch {
      failures.push('Browser did not respond to failure-page diagnostic.')
    }
  }
} finally {
  socket?.close()
  for (const child of processes.reverse()) child.kill()
  const result = { passed: failures.length === 0, checks, failures, artifactDirectory: output }
  await writeFile(path.join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n')
  // Output contains only fixture check metadata and local artifact paths.
  log(JSON.stringify(result, null, 2))
  if (failures.length) process.exitCode = 1
}
