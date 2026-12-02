/* global window, document */
;(() => {
  let stored
  try {
    stored = window.localStorage.getItem('zoho-dashboard:theme')
  } catch {
    // Storage can be unavailable in a restricted browser.
  }
  document.documentElement.dataset.theme =
    stored === 'light' || stored === 'dark'
      ? stored
      : window.matchMedia?.('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
})()
