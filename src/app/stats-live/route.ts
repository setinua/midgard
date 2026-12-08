import { getPayload } from 'payload'
import config from '@payload-config'
import { typeByPath } from '../../lib/constants'
import { snapshot } from '../../lib/online'
import { sourceLabel } from '../../lib/sources'
import { titlesForSlugs } from '../../lib/views'

export const dynamic = 'force-dynamic'

/** «Зараз на сайті» for the admin statistics page (admins and editors only). Data from lib/online.ts. */
export async function GET(req: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: req.headers })
  const role = (user as { role?: string } | null)?.role
  if (!user || (role !== 'admin' && role !== 'editor')) return Response.json({ error: 'forbidden' }, { status: 403 })

  const snap = snapshot()
  const articlePaths = snap.pages
    .map(([path]) => path.split('/').filter(Boolean))
    .filter((p) => p.length === 2 && typeByPath(p[0]))
  const titles = await titlesForSlugs(payload, [...new Set(articlePaths.map((p) => p[1]))])
  const pages = snap.pages.map(([path, n]) => {
    const parts = path.split('/').filter(Boolean)
    const t = parts.length === 2 && typeByPath(parts[0]) ? titles.get(parts[1]) : undefined
    return { path, n, title: t?.title || null, id: t?.id || null }
  })
  return Response.json(
    { total: snap.total, at: new Date().toISOString(), pages, sources: snap.sources.map(([key, n]) => ({ key, label: sourceLabel(key), n })) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
