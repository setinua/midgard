'use client'
import { useEffect } from 'react'
import { send, visitSource } from '../lib/visit'

/** Counts one view of the article and its traffic source (see app/hit/route.ts). No cookies or storage. */
export function ViewTracker({ id }: { id: number }) {
  useEffect(() => {
    if (navigator.webdriver) return
    send({ id, ...visitSource() })
  }, [id])
  return null
}
