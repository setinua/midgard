'use client'
import React, { useEffect, useState } from 'react'

type Live = { total: number; at: string; pages: { path: string; n: number; title: string | null; id: number | null }[]; sources: { key: string; label: string; n: number }[] }

const num = (n: number) => n.toLocaleString('uk-UA')
const PAGE_NAMES: Record<string, string> = { '/': 'Головна', '/poshuk': 'Пошук', '/arkhiv': 'Архів', '/rss': 'RSS' }

/** «Зараз на сайті»: refreshes every 15 s from /stats-live. */
export function LiveNow() {
  const [data, setData] = useState<Live | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let stop = false
    const load = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const r = await fetch('/stats-live', { cache: 'no-store' })
        if (!r.ok) throw new Error()
        const d = (await r.json()) as Live
        if (!stop) {
          setData(d)
          setError(false)
        }
      } catch {
        if (!stop) setError(true)
      }
    }
    load()
    const t = setInterval(load, 15_000)
    document.addEventListener('visibilitychange', load)
    return () => {
      stop = true
      clearInterval(t)
      document.removeEventListener('visibilitychange', load)
    }
  }, [])

  const articles = data?.pages.filter((p) => p.title) || []
  const other = data?.pages.filter((p) => !p.title) || []
  const max = Math.max(1, ...(data?.pages.map((p) => p.n) || [1]))
  return (
    <section className="mlive">
      <style>{`
.mlive{border:1px solid var(--theme-elevation-150);border-radius:6px;padding:16px 18px;margin:0 0 24px}
.mlive-head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.mlive-head h2{margin:0;font-size:18px}
.mlive-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#0aac23;margin-right:6px;animation:mlive 1.6s ease-in-out infinite}
@keyframes mlive{50%{opacity:.3}}
.mlive-total{font-size:32px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}
.mlive-muted{color:var(--theme-elevation-500);font-size:13px}
.mlive-cols{display:grid;grid-template-columns:1fr;gap:20px;margin-top:14px}
@media (min-width:1000px){.mlive-cols{grid-template-columns:3fr 2fr}}
.mlive h3{margin:0 0 8px;font-size:14px}
.mlive-row{display:grid;grid-template-columns:1fr 120px 36px;align-items:center;gap:10px;font-size:14px;padding:4px 0}
.mlive-row a,.mlive-row span.t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--theme-text)}
.mlive-track{height:8px;display:block}
.mlive-fill{display:block;height:100%;border-radius:0 4px 4px 0;background:#0aac23}
.mlive-n{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
      `}</style>
      <div className="mlive-head">
        <h2><span className="mlive-dot" aria-hidden="true" />Зараз на сайті</h2>
        <span className="mlive-total" aria-live="polite">{data ? num(data.total) : '…'}</span>
        <span className="mlive-muted">
          {data ? `оновлено ${new Date(data.at).toLocaleTimeString('uk-UA')} · кожні 15 с` : 'завантаження…'}
          {error ? ' · не вдалося оновити' : ''}
        </span>
      </div>
      <p className="mlive-muted" style={{ margin: '6px 0 0' }}>Відкриті вкладки за останні ~75 секунд. Ви й інші, хто увійшов в адмінку, сюди не потрапляють.</p>
      {data && data.total > 0 && (
        <div className="mlive-cols">
          <div>
            <h3>Що читають</h3>
            {articles.map((p) => (
              <div key={p.path} className="mlive-row">
                <a href={p.path} target="_blank" rel="noopener" title={p.title || ''}>{p.title}</a>
                <span className="mlive-track"><span className="mlive-fill" style={{ width: `${(p.n / max) * 100}%` }} /></span>
                <span className="mlive-n">{num(p.n)}</span>
              </div>
            ))}
            {other.length > 0 && (
              <>
                <h3 style={{ marginTop: 12 }}>Інші сторінки</h3>
                {other.map((p) => (
                  <div key={p.path} className="mlive-row">
                    <span className="t" title={p.path}>{PAGE_NAMES[p.path] || p.path}</span>
                    <span className="mlive-track"><span className="mlive-fill" style={{ width: `${(p.n / max) * 100}%` }} /></span>
                    <span className="mlive-n">{num(p.n)}</span>
                  </div>
                ))}
              </>
            )}
          </div>
          <div>
            <h3>Звідки прийшли</h3>
            {data.sources.map((s) => (
              <div key={s.key} className="mlive-row">
                <span className="t" title={s.label}>{s.label}</span>
                <span className="mlive-track"><span className="mlive-fill" style={{ width: `${(s.n / data.total) * 100}%` }} /></span>
                <span className="mlive-n">{num(s.n)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
