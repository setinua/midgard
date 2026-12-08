import { getPayload } from 'payload'
import config from '@payload-config'
import { recordView } from '../../lib/views'

export const dynamic = 'force-dynamic'

/**
 * Article view counter (components/ViewTracker sends it once per article page view).
 * Not counted: bots, requests from other sites, logged-in admin users (their own checks), more than
 * LIMIT hits a minute from one address. Always answers 204 and stores nothing about the visitor.
 */
const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|lighthouse|pagespeed|headless|python|curl|wget|httpclient|axios|go-http|java\/|facebookexternalhit|embedly|whatsapp|telegram|vkshare|bingpreview|yandex|semrush|ahrefs|mj12|dataforseo|petal|bytespider|gptbot|claude|perplexity|chatgpt|ccbot|uptime|kuma/i
const LIMIT = 30
const hits = new Map<string, { n: number; at: number }>()

const empty = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })

function overLimit(ip: string) {
  const now = Date.now()
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at > 60_000) hits.delete(k)
  const h = hits.get(ip)
  if (!h || now - h.at > 60_000) {
    hits.set(ip, { n: 1, at: now })
    return false
  }
  h.n++
  return h.n > LIMIT
}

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
    if (overLimit(ip)) return empty()
    const body = (await req.text()).slice(0, 200)
    const id = Number((JSON.parse(body) as { id?: unknown }).id)
    if (!Number.isInteger(id) || id <= 0) return empty()
    await recordView(await getPayload({ config }), id)
  } catch {
    // A broken counter must never break anything for the reader.
  }
  return empty()
}
