/**
 * «Зараз на сайті»: open tabs report the page they show every 30 s (components/SiteTracker → /hit).
 * Kept only in this server's memory (on globalThis, shared by all routes), never in the database:
 * a random per-tab id, the path, the traffic source and the time of the last report. Forgotten after WINDOW_MS.
 */

export const WINDOW_MS = 75_000
const MAX = 20_000

type Visit = { path: string; source: string; at: number }
const g = globalThis as unknown as { __midgardOnline?: Map<string, Visit> }
const visits = (g.__midgardOnline ??= new Map<string, Visit>())

function prune(now = Date.now()) {
  for (const [k, v] of visits) if (now - v.at > WINDOW_MS) visits.delete(k)
}

export function touch(sid: string, path: string, source: string) {
  const now = Date.now()
  if (visits.size >= MAX) prune(now)
  if (visits.size >= MAX && !visits.has(sid)) return
  const prev = visits.get(sid)
  // The source is where the visit came from: keep the first one for this tab.
  visits.set(sid, { path, source: prev?.source || source, at: now })
}

export const leave = (sid: string) => visits.delete(sid)

export function snapshot() {
  prune()
  const pages = new Map<string, number>()
  const sources = new Map<string, number>()
  for (const v of visits.values()) {
    pages.set(v.path, (pages.get(v.path) || 0) + 1)
    sources.set(v.source, (sources.get(v.source) || 0) + 1)
  }
  const sort = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])
  return { total: visits.size, pages: sort(pages), sources: sort(sources) }
}
