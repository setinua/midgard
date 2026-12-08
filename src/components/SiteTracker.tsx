'use client'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { send, tabId, visitSource } from '../lib/visit'

const EVERY_MS = 30_000

/** «Зараз на сайті»: while the tab is visible, tells the site every 30 s which page it shows (memory only). */
export function SiteTracker() {
  const path = usePathname()
  useEffect(() => {
    if (navigator.webdriver) return
    const ping = () => {
      if (document.visibilityState === 'visible') send({ ping: 1, sid: tabId(), path: location.pathname, ...visitSource() })
    }
    ping()
    const t = setInterval(ping, EVERY_MS)
    const onVis = () => (document.visibilityState === 'visible' ? ping() : undefined)
    const bye = () => send({ leave: 1, sid: tabId() })
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', bye)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', bye)
    }
  }, [path])
  return null
}
