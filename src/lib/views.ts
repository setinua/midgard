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

/** +1 view of a published article today, and +1 for its traffic source. False when there is no such published article. */
export async function recordView(payload: Payload, articleId: number, source = 'direct'): Promise<boolean> {
  const rows = await run<{ article_id: number }>(
    payload,
    sql`WITH v AS (
          INSERT INTO "article_views_daily" ("article_id", "day", "views")
          SELECT "id", (now() AT TIME ZONE ${TZ})::date, 1 FROM "articles" WHERE "id" = ${articleId} AND "_status" = 'published'
          ON CONFLICT ("article_id", "day") DO UPDATE SET "views" = "article_views_daily"."views" + 1
          RETURNING "article_id", "day"
        )
        INSERT INTO "article_sources_daily" ("article_id", "day", "source", "views")
        SELECT "article_id", "day", ${source.slice(0, 80)}, 1 FROM v
        ON CONFLICT ("article_id", "day", "source") DO UPDATE SET "views" = "article_sources_daily"."views" + 1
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

  const [articles, authors, noAuthor, days, authorDays] = await Promise.all([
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
    // Per author per day (0 = no author), for the authors' trend chart.
    run<{ author: number; day: string | Date; views: string }>(
      payload,
      sql`SELECT COALESCE(r."authors_id", 0) AS "author", v."day", SUM(v."views") AS "views"
          FROM "article_views_daily" v
          JOIN "articles" a ON a."id" = v."article_id"
          LEFT JOIN "articles_rels" r ON r."parent_id" = a."id" AND r."path" = 'authors' AND r."authors_id" IS NOT NULL
          WHERE ${range}${own}
          GROUP BY 1, v."day"`,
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

  const dayKey = (d: string | Date) => (typeof d === 'string' ? d.slice(0, 10) : new Date(d.getTime() + 12 * 3600_000).toISOString().slice(0, 10))
  const byDay: DayStat[] = days.map((d) => ({ day: dayKey(d.day), views: Number(d.views) }))
  const byAuthorDay = authorDays.map((d) => ({ author: Number(d.author) || null, day: dayKey(d.day), views: Number(d.views) }))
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
    authorDays: byAuthorDay,
  }
}

export type ViewCounts = { all: number; d30: number; d7: number }

const today = sql`(now() AT TIME ZONE ${TZ})::date`
const countCols = sql`COALESCE(SUM(v."views"), 0) AS "all",
  COALESCE(SUM(v."views") FILTER (WHERE v."day" > ${today} - 30), 0) AS "d30",
  COALESCE(SUM(v."views") FILTER (WHERE v."day" > ${today} - 7), 0) AS "d7"`
type CountRow = { all: string; d30: string; d7: string }
const toCounts = (r?: CountRow): ViewCounts => ({ all: Number(r?.all || 0), d30: Number(r?.d30 || 0), d7: Number(r?.d7 || 0) })

/** Views of one article: all time, last 30 and last 7 days (today included). */
export async function articleViewCounts(payload: Payload, articleId: number): Promise<ViewCounts> {
  const rows = await run<CountRow>(payload, sql`SELECT ${countCols} FROM "article_views_daily" v WHERE v."article_id" = ${articleId}`)
  return toCounts(rows[0])
}

/** Views of all materials of one author (each material counted once). */
export async function authorViewCounts(payload: Payload, authorId: number): Promise<ViewCounts> {
  const rows = await run<CountRow>(
    payload,
    sql`SELECT ${countCols} FROM "article_views_daily" v
        WHERE v."article_id" IN (SELECT r."parent_id" FROM "articles_rels" r WHERE r."path" = 'authors' AND r."authors_id" = ${authorId})`,
  )
  return toCounts(rows[0])
}

export type AuthorArticle = { id: number; title: string; slug: string; type: string; status: string; publishedAt: string | null } & ViewCounts

/** Every material of an author (drafts included), newest first, with views. */
export async function authorArticles(payload: Payload, authorId: number): Promise<AuthorArticle[]> {
  const rows = await run<{ id: number; title: string; slug: string; type: string; _status: string; published_at: string | null } & CountRow>(
    payload,
    sql`SELECT a."id", a."title", a."slug", a."type", a."_status", a."published_at", ${countCols}
        FROM "articles" a
        LEFT JOIN "article_views_daily" v ON v."article_id" = a."id"
        WHERE a."id" IN (SELECT r."parent_id" FROM "articles_rels" r WHERE r."path" = 'authors' AND r."authors_id" = ${authorId})
        GROUP BY a."id"
        ORDER BY a."published_at" DESC NULLS FIRST, a."id" DESC`,
  )
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    type: r.type,
    status: r._status,
    publishedAt: r.published_at ? new Date(r.published_at).toISOString() : null,
    ...toCounts(r),
  }))
}

/** Views by traffic source for [from, to] (only views counted after sources started being recorded, v53). */
export async function sourceStats(payload: Payload, from: string, to: string, createdBy?: number | string) {
  const own = createdBy === undefined ? sql`` : sql` AND a."created_by_id" = ${Number(createdBy)}`
  const rows = await run<{ source: string; views: string; articles: string }>(
    payload,
    sql`SELECT s."source", SUM(s."views") AS "views", COUNT(DISTINCT s."article_id") AS "articles"
        FROM "article_sources_daily" s JOIN "articles" a ON a."id" = s."article_id"
        WHERE s."day" BETWEEN ${from}::date AND ${to}::date${own}
        GROUP BY s."source" ORDER BY "views" DESC`,
  )
  return rows.map((r) => ({ source: r.source, views: Number(r.views), articles: Number(r.articles) }))
}

/** Titles of published articles for paths like /novyny/<slug> (for «що читають зараз»). */
export async function titlesForSlugs(payload: Payload, slugs: string[]) {
  if (!slugs.length) return new Map<string, { id: number; title: string; type: string }>()
  const rows = await run<{ id: number; slug: string; title: string; type: string }>(
    payload,
    sql`SELECT "id", "slug", "title", "type" FROM "articles" WHERE "slug" IN (${sql.join(slugs.map((x) => sql`${x}`), sql`, `)})`,
  )
  return new Map(rows.map((r) => [r.slug, { id: r.id, title: r.title, type: r.type }]))
}
