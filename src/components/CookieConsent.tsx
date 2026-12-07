'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { CONSENT_KEY } from '../lib/consent'

// Cookie consent (ТЗ: analytics/ad scripts only after consent).
// Choice is kept in localStorage `midgard-consent` = 'granted' | 'denied'.
// The default (denied) and the stored choice are applied by the inline GA script in layout.tsx
// before gtag('config'); this banner only asks and sends gtag('consent','update').

type W = Window & { gtag?: (...a: unknown[]) => void }

function read(): string | null {
  try {
    return localStorage.getItem(CONSENT_KEY)
  } catch {
    return null
  }
}

function apply(v: 'granted' | 'denied') {
  try {
    localStorage.setItem(CONSENT_KEY, v)
  } catch {}
  ;(window as W).gtag?.('consent', 'update', {
    analytics_storage: v,
    ad_storage: v,
    ad_user_data: v,
    ad_personalization: v,
  })
}

export function CookieConsent() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!read()) setOpen(true)
    const reopen = () => setOpen(true)
    window.addEventListener('midgard-consent-open', reopen)
    return () => window.removeEventListener('midgard-consent-open', reopen)
  }, [])

  if (!open) return null
  const choose = (v: 'granted' | 'denied') => {
    apply(v)
    setOpen(false)
  }
  return (
    <div className="cc" role="dialog" aria-live="polite" aria-label="Згода на cookie">
      <p>
        Ми використовуємо cookie для аналітики (Google Analytics), щоб розуміти, що читають на сайті. Детальніше —{' '}
        <Link href="/polityka-konfidentsiinosti">Політика конфіденційності</Link>.
      </p>
      <div className="cc-btns">
        <button type="button" className="btn cc-no" onClick={() => choose('denied')}>
          Відмовитися
        </button>
        <button type="button" className="btn" onClick={() => choose('granted')}>
          Приймаю
        </button>
      </div>
    </div>
  )
}

// Footer link: shows the banner again to change the choice.
export function CookieSettingsLink() {
  return (
    <button type="button" className="cc-link" onClick={() => window.dispatchEvent(new Event('midgard-consent-open'))}>
      Налаштування cookie
    </button>
  )
}
