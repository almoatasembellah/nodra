/**
 * Phones can't show us their console: send unexpected browser errors to
 * POST /api/v1/client-log (throttled server-side) with the page URL.
 * Uses fetch (not the axios instance) so a broken interceptor can't loop.
 */
const seen = new Set()

function send(message, stack) {
  const key = `${message}|${(stack || '').slice(0, 120)}`
  if (seen.has(key) || seen.size > 20) return
  seen.add(key)
  try {
    const xsrf = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='))
    fetch('/api/v1/client-log', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(xsrf ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrf.split('=')[1]) } : {}),
      },
      body: JSON.stringify({ message: String(message).slice(0, 2000), stack: stack ? String(stack).slice(0, 8000) : null, url: location.href.slice(0, 500) }),
    }).catch(() => {})
  } catch {
    /* never let logging break the page */
  }
}

export function installClientLog() {
  window.addEventListener('error', (e) => send(e.message || 'window.error', e.error?.stack))
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason
    if (r?.__normalized) return // API errors are already shown to the user
    send(r?.message || String(r), r?.stack)
  })
}
