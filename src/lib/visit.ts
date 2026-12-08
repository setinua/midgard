/**
 * Browser side of the counter: where this visit came from and a random id for this tab, both in memory only
 * (no cookies, no storage). Inside the site Next.js changes pages without reloading, so only the landing page
 * keeps the external referrer; later pages count as «переходи всередині сайту».
 */
let landing: string | null = null
let ref = ''
let utm = ''
let sid = ''

const host = (u: string) => {
  try {
    return u ? new URL(u).hostname : ''
  } catch {
    return ''
  }
}

export function visitSource(): { ref: string; utm: string } {
  const here = location.pathname + location.search
  if (landing === null) {
    landing = here
    ref = host(document.referrer)
    utm = new URLSearchParams(location.search).get('utm_source') || ''
  }
  return here === landing ? { ref, utm } : { ref: location.hostname, utm: '' }
}

export function tabId() {
  if (!sid) sid = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).toLowerCase()
  return sid
}

export function send(data: Record<string, unknown>) {
  const body = JSON.stringify(data)
  try {
    if (navigator.sendBeacon?.('/hit', new Blob([body], { type: 'text/plain' }))) return
  } catch {}
  fetch('/hit', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {})
}
