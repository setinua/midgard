import { sql } from '@payloadcms/db-postgres'
type SQL = ReturnType<typeof sql>
import type { Payload } from 'payload'

/**
 * View statistics. Every view of a published article adds 1 to its row for the day (Kyiv time) in
 * `article_views_daily` — totals only: no IP, no cookies, nothing about the reader is stored.
 * Reports sum those rows over a period (admin → «Статистика переглядів»).
 */

const TZ = 'Europe/Kyiv'

type Rows<T> = { rows: T[] }
const run = async <T>(payload: Payload, q: SQL) =>
  ((await (payload.db as unknown as { drizzle: { execute: (q: SQL) => Promise<Rows<T>> } }).drizzle.execute(q)).rows)

/** +1 view of a published article today. Returns false when there is no such published article. */
export async function recordView(payload: Payload, articleId: number): Promise<boolean> {
  const rows = await run<{ article_id: number }>(
    payload,
    sql`INSERT INTO "article_views_daily" ("article_id", "day", "views")
        SELECT "id", (now() AT TIME ZONE ${TZ})::date, 1 FROM "articles" WHERE "id" = ${articleId} AND "_status" = 'published'
        ON CONFLICT ("article_id", "day") DO UPDATE SET "views" = "article_views_daily"."views" + 1
        RETURNING "article_id"`,
  )
  return rows.length > 0
}

/** Today's date in Kyiv as YYYY-MM-DD. */
export const kyivToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)

export const isoDay = (v?: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : null)

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export type ArticleStat = { id: number; title: string; slug: string; type: string; publishedAt: string | null; views: number; authors: string[] }
export type AuthorStat = { id: number | null; name: string; views: number; articles: number }
export type DayStat = { day: string; views: number }

/**
 * Totals for [from, to] (inclusive, Kyiv days). `createdBy` limits everything to articles that user created
 * (the «Автор» role sees only own materials).
 */
export async function viewStats(payload: Payload, from: string, to: string, createdBy?: number | string) {
  const own = createdBy === undefined ? sql`` : sql` AND a."created_by_id" = ${Number(createdBy)}`
  const range = sql`v."day" BETWEEN ${from}::date AND ${to}::date`

  const [articles, authors, noAuthor, days] = await Promise.all([
    run<{ id: number; title: string; slug: string; type: string; published_at: string | null; views: string }>(
      payload,
      sql`SELECT a."id", a."title", a."slug", a."type", a."published_at", SUM(v."views") AS "views"
          FROM "article_views_daily" v JOIN "articles" a ON a."id" = v."article_id"
          WHERE ${range}${own}
          GROUP BY a."id" ORDER BY "views" DESC, a."published_at" DESC NULLS LAST LIMIT 500`,
    ),
    run<{ id: number; name: string; views: string; articles: string }>(
      payload,
      sql`SELECT au."id", au."name", SUM(v."views") AS "views", COUNT(DISTINCT v."article_id") AS "articles"
          FROM "article_views_daily" v
          JOIN "articles" a ON a."id" = v."article_id"
          JOIN "articles_rels" r ON r."parent_id" = a."id" AND r."path" = 'authors'
          JOIN "authors" au ON au."id" = r."authors_id"
          WHERE ${range}${own}
          GROUP BY au."id" ORDER BY "views" DESC`,
    ),
    run<{ views: string | null; articles: string }>(
      payload,
      sql`SELECT SUM(v."views") AS "views", COUNT(DISTINCT v."article_id") AS "articles"
          FROM "article_views_daily" v JOIN "articles" a ON a."id" = v."article_id"
          WHERE ${range}${own}
            AND NOT EXISTS (SELECT 1 FROM "articles_rels" r WHERE r."parent_id" = a."id" AND r."path" = 'authors' AND r."authors_id" IS NOT NULL)`,
    ),
    run<{ day: string | Date; views: string }>(
      payload,
      sql`SELECT v."day", SUM(v."views") AS "views"
          FROM "article_views_daily" v JOIN "articles" a ON a."id" = v."article_id"
          WHERE ${range}${own}
          GROUP BY v."day" ORDER BY v."day"`,
    ),
  ])

  const ids = articles.map((a) => a.id)
  const names = new Map<number, string[]>()
  if (ids.length) {
    const rels = await run<{ parent_id: number; name: string }>(
      payload,
      sql`SELECT r."parent_id", au."name" FROM "articles_rels" r JOIN "authors" au ON au."id" = r."authors_id"
          WHERE r."path" = 'authors' AND r."parent_id" IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
          ORDER BY r."parent_id", r."order"`,
    )
    for (const r of rels) names.set(r.parent_id, [...(names.get(r.parent_id) || []), r.name])
  }

  const byAuthor: AuthorStat[] = authors.map((a) => ({ id: a.id, name: a.name, views: Number(a.views), articles: Number(a.articles) }))
  if (Number(noAuthor[0]?.views || 0) > 0) {
    byAuthor.push({ id: null, name: 'Без автора (підпис «Редакція» тощо)', views: Number(noAuthor[0].views), articles: Number(noAuthor[0].articles) })
    byAuthor.sort((a, b) => b.views - a.views)
  }

  const byDay: DayStat[] = days.map((d) => ({ day: typeof d.day === 'string' ? d.day.slice(0, 10) : kyivToday(d.day), views: Number(d.views) }))
  return {
    total: byDay.reduce((s, d) => s + d.views, 0),
    articles: articles.map<ArticleStat>((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      type: a.type,
      publishedAt: a.published_at ? new Date(a.published_at).toISOString() : null,
      views: Number(a.views),
      authors: names.get(a.id) || [],
    })),
    authors: byAuthor,
    days: byDay,
  }
}
