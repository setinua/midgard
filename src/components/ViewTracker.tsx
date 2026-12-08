'use client'
import { useEffect } from 'react'

/** Counts one view of the article (see app/hit/route.ts). Sends only the article id; no cookies or storage. */
export function ViewTracker({ id }: { id: number }) {
  useEffect(() => {
    if (navigator.webdriver) return
    const body = JSON.stringify({ id })
    try {
      if (navigator.sendBeacon?.('/hit', new Blob([body], { type: 'text/plain' }))) return
    } catch {}
    fetch('/hit', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {})
  }, [id])
  return null
}
