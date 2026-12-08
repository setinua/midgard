import type { AdminViewServerProps } from 'payload'
import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import { redirect } from 'next/navigation'
import React from 'react'
import { typeByValue } from '../../lib/constants'
import { CHANNELS, channelOf, sourceLabel } from '../../lib/sources'
import { addDays, isoDay, kyivToday, sourceStats, viewStats } from '../../lib/views'
import { LiveNow } from './LiveNow'
import { StatsCharts, type ChartData } from './StatsCharts'

/**
 * Admin → «Статистика переглядів» (/admin/statystyka): views of articles and authors for a period.
 * Admins and editors see everything; the «Автор» role sees only the materials they created.
 */

/** The counter went live with v51 (8 Dec 2026): no data before this day. */
const COUNTER_START = process.env.STATS_START || '2026-12-08'

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000) + 1

const PRESETS: { key: string; label: string; range: (today: string) => [string, string] }[] = [
  { key: 'today', label: 'Сьогодні', range: (t) => [t, t] },
  { key: 'yesterday', label: 'Вчора', range: (t) => [addDays(t, -1), addDays(t, -1)] },
  { key: '7', label: '7 днів', range: (t) => [addDays(t, -6), t] },
  { key: '30', label: '30 днів', range: (t) => [addDays(t, -29), t] },
  { key: 'month', label: 'Цей місяць', range: (t) => [`${t.slice(0, 8)}01`, t] },
  {
    key: 'prevmonth',
    label: 'Минулий місяць',
    range: (t) => {
      const firstThis = `${t.slice(0, 8)}01`
      const lastPrev = addDays(firstThis, -1)
      return [`${lastPrev.slice(0, 8)}01`, lastPrev]
    },
  },
  { key: 'year', label: 'Цей рік', range: (t) => [`${t.slice(0, 4)}-01-01`, t] },
  { key: 'all', label: 'Увесь час', range: (t) => [COUNTER_START, t] },
]

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const fmtShort = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const num = (n: number) => n.toLocaleString('uk-UA')
const pct = (n: number, total: number) => (total ? `${((n / total) * 100).toLocaleString('uk-UA', { maximumFractionDigits: 1 })}%` : '—')

const css = `
.mstats{padding-bottom:64px}
.mstats h1{margin:24px 0 4px}
.mstats .muted{color:var(--theme-elevation-500)}
.mstats .presets{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 12px}
.mstats .presets a{padding:6px 12px;border:1px solid var(--theme-elevation-150);border-radius:4px;text-decoration:none;color:var(--theme-text)}
.mstats .presets a[aria-current="true"]{background:var(--theme-elevation-800);border-color:var(--theme-elevation-800);color:var(--theme-elevation-0)}
.mstats form{display:flex;flex-wrap:wrap;align-items:end;gap:12px;margin-bottom:24px}
.mstats form label{display:flex;flex-direction:column;gap:4px;font-size:13px}
.mstats form input{padding:6px 8px;border:1px solid var(--theme-elevation-150);border-radius:4px;background:var(--theme-input-bg);color:var(--theme-text);font:inherit}
.mstats form button{padding:7px 16px;border:0;border-radius:4px;background:var(--theme-elevation-800);color:var(--theme-elevation-0);font:inherit;cursor:pointer}
.mstats .kpis{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:28px}
.mstats .kpi{padding:14px 18px;border:1px solid var(--theme-elevation-150);border-radius:6px;min-width:180px}
.mstats .kpi b{display:block;font-size:28px;line-height:1.2;font-variant-numeric:tabular-nums}
.mstats h2{margin:32px 0 10px;font-size:20px}
.mstats .tw{overflow-x:auto}
.mstats table{width:100%;border-collapse:collapse;font-size:14px}
.mstats th,.mstats td{padding:8px 10px;border-bottom:1px solid var(--theme-elevation-100);text-align:left;vertical-align:top}
.mstats th{font-weight:600;color:var(--theme-elevation-600);font-size:13px}
.mstats td.n,.mstats th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mstats td a{color:var(--theme-text)}
.mstats .links a{margin-right:10px;font-size:13px;color:var(--theme-elevation-600)}
.mstats .bar{height:6px;border-radius:3px;background:var(--theme-success-500,#3a7);margin-top:4px}
.mstats details{margin-top:24px}
.mstats summary{cursor:pointer;font-weight:600}
.mstats .note{font-size:13px;color:var(--theme-elevation-500);margin-top:8px;max-width:760px}
`

export async function StatsView({ initPageResult, searchParams, params }: AdminViewServerProps) {
  const { req, permissions, visibleEntities, locale } = initPageResult
  const user = req.user as { id: number | string; role?: string } | null
  if (!user) redirect('/admin/login?redirect=%2Fadmin%2Fstatystyka')

  const sp = (searchParams || {}) as Record<string, string | string[] | undefined>
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined
  const today = kyivToday()
  let from = isoDay(one('from'))
  let to = isoDay(one('to'))
  const presetKey = from || to ? null : one('p') || '30'
  if (!from || !to) {
    const p = PRESETS.find((x) => x.key === presetKey) || PRESETS[3]
    ;[from, to] = p.range(today)
  }
  if (from > to) [from, to] = [to, from]

  const onlyOwn = user.role === 'author'
  const [s, src] = await Promise.all([
    viewStats(req.payload, from, to, onlyOwn ? user.id : undefined),
    sourceStats(req.payload, from, to, onlyOwn ? user.id : undefined),
  ])
  const channelTotals = new Map<string, number>()
  for (const x of src) channelTotals.set(channelOf(x.source), (channelTotals.get(channelOf(x.source)) || 0) + x.views)
  const maxArticle = s.articles[0]?.views || 0
  // Average over the days of the period the counter was running (not only days that had views).
  const countedFrom = from > COUNTER_START ? from : COUNTER_START
  const countedTo = to < today ? to : today
  const periodDays = countedFrom <= countedTo ? daysBetween(countedFrom, countedTo) : 1

  // Chart data: every day of the counted period (zeros included), authors, top-5 authors' daily trend.
  const dayList: string[] = []
  for (let d = countedFrom; d <= countedTo && dayList.length < 3700; d = addDays(d, 1)) dayList.push(d)
  const perDay = new Map(s.days.map((d) => [d.day, d.views]))
  const top = s.authors.slice(0, 5)
  const chart: ChartData = {
    days: dayList,
    totals: dayList.map((d) => perDay.get(d) || 0),
    authors: s.authors.map((a) => ({ key: String(a.id ?? 0), name: a.id ? a.name : 'Без автора', views: a.views })),
    trend: top.map((a) => {
      const m = new Map(s.authorDays.filter((x) => (x.author ?? null) === (a.id ?? null)).map((x) => [x.day, x.views]))
      return { key: String(a.id ?? 0), name: a.id ? a.name : 'Без автора', values: dayList.map((d) => m.get(d) || 0) }
    }),
    channels: CHANNELS.filter((c) => channelTotals.get(c)).map((c) => ({ key: c, name: c, views: channelTotals.get(c)! })).sort((a, b) => b.views - a.views),
    sources: src.map((x) => ({ key: x.source, name: sourceLabel(x.source), views: x.views })),
  }

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user || undefined}
      visibleEntities={visibleEntities}
    >
      <Gutter className="mstats">
        <style>{css}</style>
        <h1>Статистика переглядів</h1>
        <p className="muted">
          {from === to ? fmtDay(from) : `${fmtDay(from)} — ${fmtDay(to)}`} · за київським часом
          {onlyOwn ? ' · лише ваші матеріали' : ''}
        </p>

        {!onlyOwn && <LiveNow />}
        <nav className="presets" aria-label="Період">
          {PRESETS.map((p) => (
            <a key={p.key} href={`/admin/statystyka?p=${p.key}`} aria-current={presetKey === p.key ? 'true' : undefined}>
              {p.label}
            </a>
          ))}
        </nav>
        <form method="get" action="/admin/statystyka">
          <label>
            З
            <input type="date" name="from" defaultValue={from} max={today} />
          </label>
          <label>
            По
            <input type="date" name="to" defaultValue={to} max={today} />
          </label>
          <button type="submit">Показати</button>
        </form>

        <div className="kpis">
          <div className="kpi">
            <span className="muted">Переглядів</span>
            <b>{num(s.total)}</b>
          </div>
          <div className="kpi">
            <span className="muted">Матеріалів з переглядами</span>
            <b>{num(s.articles.length)}</b>
          </div>
          <div className="kpi">
            <span className="muted">У середньому за день</span>
            <b>{num(Math.round(s.total / periodDays))}</b>
          </div>
        </div>

        {s.total === 0 ? (
          <p>За цей період переглядів немає. Лічильник працює з 8 грудня 2026 року: давніші перегляди не враховані.</p>
        ) : (
          <>
            <StatsCharts data={chart} />
            <h2>Автори</h2>
            <div className="tw"><table>
              <thead>
                <tr>
                  <th>Автор</th>
                  <th className="n">Матеріалів</th>
                  <th className="n">Переглядів</th>
                  <th className="n">Частка</th>
                </tr>
              </thead>
              <tbody>
                {s.authors.map((a) => (
                  <tr key={a.id ?? 'none'}>
                    <td>{a.id ? <a href={`/admin/collections/authors/${a.id}`}>{a.name}</a> : a.name}</td>
                    <td className="n">{num(a.articles)}</td>
                    <td className="n">{num(a.views)}</td>
                    <td className="n">{pct(a.views, s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <p className="note">Якщо в матеріалу кілька авторів, його перегляди зараховуються кожному з них повністю, тому сума по авторах може бути більшою за загальну.</p>

            <h2>Матеріали</h2>
            <div className="tw"><table style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th className="n">#</th>
                  <th>Матеріал</th>
                  <th>Автори</th>
                  <th>Тип</th>
                  <th>Опубліковано</th>
                  <th className="n">Переглядів</th>
                </tr>
              </thead>
              <tbody>
                {s.articles.map((a, i) => (
                  <tr key={a.id}>
                    <td className="n muted">{i + 1}</td>
                    <td>
                      <a href={`/admin/collections/articles/${a.id}`}>{a.title}</a>
                      <div className="links">
                        <a href={`/${typeByValue(a.type)?.path}/${a.slug}`} target="_blank" rel="noopener">на сайті ↗</a>
                      </div>
                      <div className="bar" style={{ width: `${Math.max(2, (a.views / maxArticle) * 100)}%` }} />
                    </td>
                    <td>{a.authors.join(', ') || <span className="muted">—</span>}</td>
                    <td>{typeByValue(a.type)?.label || a.type}</td>
                    <td className="muted">{a.publishedAt ? fmtDay(a.publishedAt.slice(0, 10)) : '—'}</td>
                    <td className="n">{num(a.views)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            {s.articles.length === 500 && <p className="note">Показано 500 найпопулярніших матеріалів.</p>}

            {src.length > 0 && (
              <details>
                <summary>Усі джерела трафіку ({src.length})</summary>
                <div className="tw"><table style={{ maxWidth: 720, marginTop: 8 }}>
                  <thead>
                    <tr><th>Джерело</th><th>Канал</th><th className="n">Матеріалів</th><th className="n">Переглядів</th></tr>
                  </thead>
                  <tbody>
                    {src.map((x) => (
                      <tr key={x.source}>
                        <td>{sourceLabel(x.source)}</td>
                        <td className="muted">{channelOf(x.source)}</td>
                        <td className="n">{num(x.articles)}</td>
                        <td className="n">{num(x.views)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </details>
            )}
            <details>
              <summary>По днях</summary>
              <table style={{ maxWidth: 360, marginTop: 8 }}>
                <tbody>
                  {s.days.map((d) => (
                    <tr key={d.day}>
                      <td>{fmtShort(d.day)}</td>
                      <td className="n">{num(d.views)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
        <p className="note">
          Рахуються перегляди опублікованих матеріалів реальними відвідувачами, усіма, а не лише тими, хто прийняв cookie: сайт зберігає тільки суму за день, нічого про відвідувача. Не рахуються пошукові й інші боти, відкриття з увійденої адмінки та понад 30 відкриттів за хвилину з однієї адреси. Через це цифри не збігаються з Google Analytics: GA бачить лише тих, хто прийняв cookie.
        </p>
      </Gutter>
    </DefaultTemplate>
  )
}
