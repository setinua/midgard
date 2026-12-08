import { getPayload } from 'payload'
import config from '@payload-config'
import { leave, touch } from '../../lib/online'
import { classifySource } from '../../lib/sources'
import { recordView } from '../../lib/views'

export const dynamic = 'force-dynamic'

/**
 * Visit counter (components/ViewTracker, components/SiteTracker). Three kinds of messages:
 * - view   {id, ref, utm}        → +1 view of the article and of its traffic source, in the database (daily totals);
 * - ping   {sid, path, ref, utm} → «зараз на сайті», kept in memory only (lib/online.ts);
 * - leave  {sid}                 → the tab was closed.
 * Not counted: bots, requests from other sites, logged-in admin users, floods from one address.
 * Always answers 204; stores nothing that identifies the visitor (sid is random per tab and lives in memory).
 */
const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|lighthouse|pagespeed|headless|python|curl|wget|httpclient|axios|go-http|java\/|facebookexternalhit|embedly|whatsapp|telegram|vkshare|bingpreview|yandex|semrush|ahrefs|mj12|dataforseo|petal|bytespider|gptbot|claude|perplexity|chatgpt|ccbot|uptime|kuma/i
const LIMITS = { view: 30, ping: 240 }
const hits = new Map<string, { n: number; at: number }>()

const empty = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })

function overLimit(key: string, limit: number) {
  const now = Date.now()
  if (hits.size > 10000) for (const [k, v] of hits) if (now - v.at > 60_000) hits.delete(k)
  const h = hits.get(key)
  if (!h || now - h.at > 60_000) {
    hits.set(key, { n: 1, at: now })
    return false
  }
  h.n++
  return h.n > limit
}

type Body = { id?: unknown; ping?: unknown; leave?: unknown; sid?: unknown; path?: unknown; ref?: unknown; utm?: unknown }
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export async function POST(req: Request) {
  try {
    const ua = req.headers.get('user-agent') || ''
    if (!ua || BOT.test(ua)) return empty()
    const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(':')[0]
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).hostname !== host) return empty()
    if (req.headers.get('sec-fetch-site') === 'cross-site') return empty()
    if (/(?:^|;\s*)payload-token=/.test(req.headers.get('cookie') || '')) return empty()
    const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'

    const b = JSON.parse((await req.text()).slice(0, 1000)) as Body
    const sid = str(b.sid, 40)
    const validSid = /^[a-z0-9-]{8,40}$/i.test(sid)
    if (b.leave) {
      if (validSid) leave(sid)
      return empty()
    }
    const source = classifySource(str(b.ref, 200), str(b.utm, 60), host)
    if (b.ping) {
      if (!validSid || overLimit(`p:${ip}`, LIMITS.ping)) return empty()
      const path = str(b.path, 200).split(/[?#]/)[0]
      if (!path.startsWith('/') || path.startsWith('/admin')) return empty()
      touch(sid, path, source)
      return empty()
    }
    if (overLimit(`v:${ip}`, LIMITS.view)) return empty()
    const id = Number(b.id)
    if (!Number.isInteger(id) || id <= 0) return empty()
    await recordView(await getPayload({ config }), id, source)
  } catch {
    // A broken counter must never break anything for the reader.
  }
  return empty()
}
