/**
 * Browser side of the counter: where this visit came from and a random id for this tab, both in memory only
 * (no cookies, no storage). The source is taken once, on the page the reader entered the site with, and every
 * later page of the same visit is counted under it (as Google Analytics does): a reader from Google who opens
 * three articles gives Google 3 views. Inside the site Next.js changes pages without reloading, so this memory
 * lasts the whole visit; only a full reload from an internal link starts over and counts as «всередині сайту».
 */
let ready = false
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
  if (!ready) {
    ready = true
    ref = host(document.referrer)
    utm = new URLSearchParams(location.search).get('utm_source') || ''
  }
  return { ref, utm }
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
