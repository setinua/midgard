import type { DefaultServerCellComponentProps, UIFieldServerProps } from 'payload'
import React from 'react'
import { typeByValue } from '../../lib/constants'
import { articleViewCounts, authorArticles, authorViewCounts, type ViewCounts } from '../../lib/views'

/** Admin pieces showing view statistics (lib/views.ts) in the article and author lists and edit pages. */

const num = (n: number) => n.toLocaleString('uk-UA')
const COUNTER_NOTE = 'Перегляди рахуються з 8 грудня 2026 року; без ботів і без переглядів з увійденої адмінки.'

function CountsCell({ c }: { c: ViewCounts }) {
  return (
    <span title={`За 7 днів: ${num(c.d7)} · за 30 днів: ${num(c.d30)} · за весь час: ${num(c.all)}`} style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      <b>{num(c.all)}</b>
      {c.d7 > 0 && <span style={{ color: 'var(--theme-elevation-500)' }}> · +{num(c.d7)} за 7 дн.</span>}
    </span>
  )
}

/** «Перегляди» column in Матеріали. */
export async function ArticleViewsCell({ rowData, payload }: DefaultServerCellComponentProps) {
  const id = Number(rowData?.id)
  if (!id) return null
  return <CountsCell c={await articleViewCounts(payload, id)} />
}

/** «Перегляди» column in Автори. */
export async function AuthorViewsCell({ rowData, payload }: DefaultServerCellComponentProps) {
  const id = Number(rowData?.id)
  if (!id) return null
  return <CountsCell c={await authorViewCounts(payload, id)} />
}

const box: React.CSSProperties = { border: '1px solid var(--theme-elevation-150)', borderRadius: 4, padding: '12px 14px', marginBottom: 24 }
const muted: React.CSSProperties = { color: 'var(--theme-elevation-500)', fontSize: 13 }

/** Sidebar block on the article edit page. */
export async function ArticleViewsField({ id, payload }: UIFieldServerProps) {
  if (!id) return null
  const c = await articleViewCounts(payload, Number(id))
  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>Перегляди</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontVariantNumeric: 'tabular-nums' }}>
        <span style={muted}>7 днів</span><b>{num(c.d7)}</b>
        <span style={muted}>30 днів</span><b>{num(c.d30)}</b>
        <span style={muted}>Весь час</span><b>{num(c.all)}</b>
      </div>
      <div style={{ ...muted, marginTop: 8 }}>{COUNTER_NOTE} <a href="/admin/statystyka">Уся статистика →</a></div>
    </div>
  )
}

const th: React.CSSProperties = { textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid var(--theme-elevation-150)', fontWeight: 600, fontSize: 13, color: 'var(--theme-elevation-600)' }
const td: React.CSSProperties = { padding: '8px 10px', borderBottom: '1px solid var(--theme-elevation-100)', verticalAlign: 'top' }
const n: React.CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }

/** «Матеріали й перегляди» on the author edit page: every material of the author with its views. */
export async function AuthorArticlesField({ id, payload }: UIFieldServerProps) {
  if (!id) return <p style={muted}>Список матеріалів з’явиться після збереження автора.</p>
  const rows = await authorArticles(payload, Number(id))
  const total = rows.reduce((s, r) => ({ all: s.all + r.all, d30: s.d30 + r.d30, d7: s.d7 + r.d7 }), { all: 0, d30: 0, d7: 0 })
  const published = rows.filter((r) => r.status === 'published').length
  return (
    <div style={{ margin: '8px 0 32px' }}>
      <h3 style={{ margin: '0 0 6px' }}>Матеріали й перегляди</h3>
      <p style={muted}>
        Матеріалів: {num(rows.length)} (опубліковано {num(published)}) · переглядів за 7 днів: {num(total.d7)}, за 30 днів: {num(total.d30)}, за весь час: {num(total.all)}. {COUNTER_NOTE}
      </p>
      {rows.length === 0 ? (
        <p>У цього автора ще немає матеріалів.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr>
                <th style={th}>Матеріал</th>
                <th style={th}>Тип</th>
                <th style={th}>Опубліковано</th>
                <th style={{ ...th, textAlign: 'right' }}>7 днів</th>
                <th style={{ ...th, textAlign: 'right' }}>30 днів</th>
                <th style={{ ...th, textAlign: 'right' }}>Весь час</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={td}>
                    <a href={`/admin/collections/articles/${r.id}`}>{r.title || '(без заголовка)'}</a>
                    {r.status === 'published' && r.slug ? (
                      <a href={`/${typeByValue(r.type)?.path}/${r.slug}`} target="_blank" rel="noopener" style={{ ...muted, marginLeft: 8 }}>на сайті ↗</a>
                    ) : (
                      <span style={{ ...muted, marginLeft: 8 }}>чернетка</span>
                    )}
                  </td>
                  <td style={td}>{typeByValue(r.type)?.label || r.type}</td>
                  <td style={{ ...td, ...muted }}>{r.publishedAt ? new Date(r.publishedAt).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' }) : '—'}</td>
                  <td style={n}>{num(r.d7)}</td>
                  <td style={n}>{num(r.d30)}</td>
                  <td style={{ ...n, fontWeight: 600 }}>{num(r.all)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p style={muted}>Статистика за будь-який період — <a href="/admin/statystyka">«Статистика переглядів»</a>.</p>
    </div>
  )
}

/** «Автори» column in Матеріали: author names, or the byline («Редакція») when there are none. */
export async function ArticleAuthorsCell({ rowData, payload }: DefaultServerCellComponentProps) {
  const ids = ((rowData?.authors as unknown[]) || []).map((x) => (typeof x === 'object' && x ? (x as { id: number }).id : Number(x))).filter(Boolean)
  if (!ids.length) return <span style={{ color: 'var(--theme-elevation-500)' }}>{(rowData?.byline as string) || 'Редакція'}</span>
  const res = await payload.find({ collection: 'authors', where: { id: { in: ids } }, depth: 0, limit: ids.length, select: { name: true } })
  const names = new Map(res.docs.map((d) => [d.id, d.name]))
  return <span>{ids.map((id) => names.get(id)).filter(Boolean).join(', ')}</span>
}
