'use client'
import React, { useEffect, useRef, useState } from 'react'

/**
 * Charts for «Статистика переглядів»: views per day (columns), authors (horizontal bars) and the authors' trend
 * (lines, top 5). Colors: categorical slots 1–5 of the dataviz reference palette, validated for color-blind safety
 * in light and dark admin themes; every value is also in the tables below the charts.
 */

export type ChartData = {
  days: string[] // every day of the period, YYYY-MM-DD
  totals: number[] // views per day, same order
  authors: { key: string; name: string; views: number }[] // sorted desc
  trend: { key: string; name: string; values: number[] }[] // top authors, values per day
  channels: { key: string; name: string; views: number }[] // traffic source groups, sorted desc
  sources: { key: string; name: string; views: number }[] // traffic sources, sorted desc
}

const num = (n: number) => n.toLocaleString('uk-UA')
const dayLabel = (d: string, long = false) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('uk-UA', long ? { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Rounded "nice" upper bound and ticks for a y axis starting at 0. */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return { top: 1, ticks: [0, 1] }
  const raw = max / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || raw
  const top = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100)
  return { top, ticks }
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Which day labels to print on the x axis so they never collide. */
const labelEvery = (n: number, width: number) => Math.max(1, Math.ceil(n / Math.max(1, Math.floor(width / 64))))

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: React.ReactNode }) {
  const left = Math.min(Math.max(x + 12, 0), Math.max(0, width - 220))
  return (
    <div className="mviz-tip" style={{ left, top: Math.max(0, y - 10) }} role="status">
      {children}
    </div>
  )
}

function DailyChart({ days, totals }: { days: string[]; totals: number[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 240
  const pad = { l: 48, r: 8, t: 12, b: 28 }
  const { top, ticks } = niceTicks(Math.max(...totals, 0))
  const plotW = Math.max(0, width - pad.l - pad.r)
  const plotH = H - pad.t - pad.b
  const slot = days.length ? plotW / days.length : 0
  const gap = slot > 8 ? 2 : slot > 4 ? 1 : 0
  const barW = Math.max(1, slot - gap)
  const y = (v: number) => pad.t + plotH - (v / top) * plotH
  const every = labelEvery(days.length, plotW)
  const avg = totals.reduce((s, v) => s + v, 0) / Math.max(1, totals.length)
  return (
    <div ref={ref} className="mviz-box" onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label="Перегляди по днях">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="mviz-grid" />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="mviz-axis">{num(t)}</text>
            </g>
          ))}
          {days.map((d, i) => {
            const h = Math.max(0, (totals[i] / top) * plotH)
            const x = pad.l + i * slot + gap / 2
            const r = Math.min(4, barW / 2, h)
            return (
              <g key={d}>
                {h > 0 && (
                  <path
                    d={`M${x},${pad.t + plotH} V${pad.t + plotH - h + r} Q${x},${pad.t + plotH - h} ${x + r},${pad.t + plotH - h} H${x + barW - r} Q${x + barW},${pad.t + plotH - h} ${x + barW},${pad.t + plotH - h + r} V${pad.t + plotH} Z`}
                    className="mviz-bar"
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
                <rect x={pad.l + i * slot} y={pad.t} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
                {i % every === 0 && (
                  <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="mviz-axis">{dayLabel(d)}</text>
                )}
              </g>
            )
          })}
          {days.length > 2 && avg > 0 && (
            <line x1={pad.l} x2={width - pad.r} y1={y(avg)} y2={y(avg)} className="mviz-avg" />
          )}
          <line x1={pad.l} x2={width - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="mviz-base" />
        </svg>
      )}
      {hover !== null && width > 0 && (
        <Tooltip x={pad.l + hover * slot + slot / 2} y={y(totals[hover])} width={width}>
          <div className="mviz-tip-head">{dayLabel(days[hover], true)}</div>
          <div className="mviz-tip-row"><b>{num(totals[hover])}</b> переглядів</div>
        </Tooltip>
      )}
    </div>
  )
}

function AuthorBars({ authors, label = 'Перегляди за авторами', limit = 10 }: { authors: ChartData['authors']; label?: string; limit?: number }) {
  const rows = authors.slice(0, limit)
  const max = Math.max(...rows.map((a) => a.views), 1)
  const total = authors.reduce((s, a) => s + a.views, 0)
  return (
    <div className="mviz-bars" role="img" aria-label={label}>
      {rows.map((a) => (
        <div key={a.key} className="mviz-barrow" title={`${a.name}: ${num(a.views)} переглядів`}>
          <span className="mviz-barname">{a.name}</span>
          <span className="mviz-bartrack">
            <span className="mviz-barfill" style={{ width: `${Math.max(0.5, (a.views / max) * 100)}%` }} />
          </span>
          <span className="mviz-barval">
            <b>{num(a.views)}</b> <span className="mviz-muted">{total ? `${Math.round((a.views / total) * 100)}%` : ''}</span>
          </span>
        </div>
      ))}
      {authors.length > limit && <div className="mviz-muted" style={{ fontSize: 13 }}>Показано {limit} з {authors.length}; усі — у таблиці нижче.</div>}
    </div>
  )
}

function TrendChart({ days, trend }: { days: string[]; trend: ChartData['trend'] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const H = 260
  const pad = { l: 48, r: 12, t: 12, b: 28 }
  const { top, ticks } = niceTicks(Math.max(0, ...trend.flatMap((s) => s.values)))
  const plotW = Math.max(0, width - pad.l - pad.r)
  const plotH = H - pad.t - pad.b
  const x = (i: number) => pad.l + (days.length > 1 ? (i / (days.length - 1)) * plotW : plotW / 2)
  const y = (v: number) => pad.t + plotH - (v / top) * plotH
  const every = labelEvery(days.length, plotW)
  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rx = e.clientX - e.currentTarget.getBoundingClientRect().left
    setHover(Math.max(0, Math.min(days.length - 1, Math.round((rx / plotW) * (days.length - 1)))))
  }
  return (
    <>
      <div className="mviz-legend">
        {trend.map((s, i) => (
          <button
            key={s.key}
            type="button"
            className="mviz-key"
            aria-pressed={focus === s.key}
            onMouseEnter={() => setFocus(s.key)}
            onMouseLeave={() => setFocus(null)}
            onFocus={() => setFocus(s.key)}
            onBlur={() => setFocus(null)}
          >
            <span className="mviz-swatch" style={{ background: `var(--series-${i + 1})` }} />
            {s.name}
          </button>
        ))}
      </div>
      <div ref={ref} className="mviz-box" onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label="Динаміка переглядів за авторами">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="mviz-grid" />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="mviz-axis">{num(t)}</text>
              </g>
            ))}
            {days.map((d, i) =>
              i % every === 0 ? (
                <text key={d} x={x(i)} y={H - 8} textAnchor="middle" className="mviz-axis">{dayLabel(d)}</text>
              ) : null,
            )}
            <line x1={pad.l} x2={width - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="mviz-base" />
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + plotH} className="mviz-cross" />}
            {trend.map((s, i) => (
              <g key={s.key} opacity={focus && focus !== s.key ? 0.2 : 1}>
                <polyline
                  points={s.values.map((v, j) => `${x(j)},${y(v)}`).join(' ')}
                  fill="none"
                  stroke={`var(--series-${i + 1})`}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {hover !== null && (
                  <circle cx={x(hover)} cy={y(s.values[hover])} r={4} fill={`var(--series-${i + 1})`} className="mviz-dot" />
                )}
              </g>
            ))}
            <rect x={pad.l} y={pad.t} width={plotW} height={plotH} fill="transparent" onMouseMove={onMove} />
          </svg>
        )}
        {hover !== null && width > 0 && (
          <Tooltip x={x(hover)} y={pad.t + 20} width={width}>
            <div className="mviz-tip-head">{dayLabel(days[hover], true)}</div>
            {trend
              .map((s, i) => ({ s, i }))
              .sort((a, b) => b.s.values[hover] - a.s.values[hover])
              .map(({ s, i }) => (
                <div key={s.key} className="mviz-tip-row">
                  <span className="mviz-tip-key" style={{ background: `var(--series-${i + 1})` }} />
                  <span className="mviz-tip-name">{s.name}</span>
                  <b>{num(s.values[hover])}</b>
                </div>
              ))}
          </Tooltip>
        )}
      </div>
    </>
  )
}

const css = `
.mviz{
  --series-1:#257de0;--series-2:#f47230;--series-3:#00b894;--series-4:#f2a600;--series-5:#ee7fac;
  --viz-text:var(--theme-text);--viz-muted:var(--theme-elevation-500);--viz-grid:var(--theme-elevation-100);--viz-base:var(--theme-elevation-300);
}
html[data-theme="dark"] .mviz{--series-1:#338ced;--series-2:#e76624;--series-3:#00a888;--series-4:#d28e05;--series-5:#e24d8b}
.mviz-layout{display:grid;grid-template-columns:1fr;gap:20px;margin:8px 0 8px}
@media (min-width:1100px){.mviz-layout{grid-template-columns:3fr 2fr}}
.mviz-card{border:1px solid var(--theme-elevation-150);border-radius:6px;padding:16px 18px;min-width:0}
.mviz-card h3{margin:0 0 2px;font-size:16px}
.mviz-card p{margin:0 0 12px;font-size:13px;color:var(--viz-muted)}
.mviz-box{position:relative}
.mviz-box svg{display:block;overflow:visible}
.mviz-axis{font-size:11px;fill:var(--viz-muted);font-variant-numeric:tabular-nums}
line.mviz-grid{stroke:var(--viz-grid);stroke-width:1}
.mviz-base{stroke:var(--viz-base);stroke-width:1}
.mviz-avg{stroke:var(--viz-muted);stroke-width:1;stroke-dasharray:4 4}
.mviz-cross{stroke:var(--viz-muted);stroke-width:1}
.mviz-bar{fill:var(--series-1);transition:opacity .12s}
.mviz-dot{stroke:var(--theme-elevation-0);stroke-width:2}
.mviz-tip{position:absolute;pointer-events:none;min-width:150px;max-width:220px;padding:8px 10px;border-radius:6px;background:var(--theme-elevation-0);border:1px solid var(--theme-elevation-150);box-shadow:0 4px 14px rgba(0,0,0,.15);font-size:13px;z-index:2;transform:translateY(-100%)}
.mviz-tip-head{color:var(--viz-muted);margin-bottom:4px}
.mviz-tip-row{display:flex;align-items:center;gap:6px;font-variant-numeric:tabular-nums}
.mviz-tip-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mviz-tip-key{width:12px;height:2px;border-radius:1px;flex:none}
.mviz-bars{display:flex;flex-direction:column;gap:10px}
.mviz-barrow{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;align-items:center;gap:10px;font-size:13px}
.mviz-barname{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mviz-bartrack{height:14px;display:block}
.mviz-barfill{display:block;height:100%;background:var(--series-1);border-radius:0 4px 4px 0}
.mviz-barval{font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right;min-width:72px}
.mviz-muted{color:var(--viz-muted)}
.mviz-subhead{font-size:13px;font-weight:600;margin:0 0 10px;color:var(--viz-muted)}
.mviz-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-bottom:10px}
.mviz-key{display:inline-flex;align-items:center;gap:6px;padding:2px 0;border:0;background:none;color:var(--viz-text);font:inherit;font-size:13px;cursor:default}
.mviz-swatch{width:14px;height:3px;border-radius:2px}
`

export function StatsCharts({ data }: { data: ChartData }) {
  const multiDay = data.days.length > 1
  return (
    <div className="mviz">
      <style>{css}</style>
      <div className="mviz-layout">
        {multiDay && (
          <section className="mviz-card">
            <h3>Перегляди по днях</h3>
            <p>Усі матеріали разом; пунктир — середнє за день ({num(Math.round(data.totals.reduce((a, b) => a + b, 0) / Math.max(1, data.totals.length)))}). Наведіть на стовпчик, щоб побачити число.</p>
            <DailyChart days={data.days} totals={data.totals} />
          </section>
        )}
        <section className="mviz-card" style={multiDay ? undefined : { gridColumn: '1 / -1' }}>
          <h3>Автори</h3>
          <p>Перегляди матеріалів автора за період і частка від усіх.</p>
          <AuthorBars authors={data.authors} />
        </section>
      </div>
      {data.sources.length > 0 && (
        <section className="mviz-card" style={{ marginTop: 20 }}>
          <h3>Джерела трафіку</h3>
          <p>Звідки читачі зайшли на сайт (перегляди за період): усі матеріали, відкриті за один візит, рахуються на джерело входу — хто прийшов з Google і прочитав три статті, дає Google 3 перегляди (з 9 грудня 2026 р.; раніше переходи між сторінками йшли в «Всередині сайту»). «Прямі заходи» — закладки, введена адреса й застосунки, що не передають джерело (часто Viber, WhatsApp, пошта). Рахується з 8 грудня 2026 року.</p>
          <div className="mviz-layout" style={{ margin: 0 }}>
            <div>
              <div className="mviz-subhead">Канали</div>
              <AuthorBars authors={data.channels} label="Перегляди за каналами" />
            </div>
            <div>
              <div className="mviz-subhead">Сайти й сервіси</div>
              <AuthorBars authors={data.sources} label="Перегляди за джерелами" limit={12} />
            </div>
          </div>
        </section>
      )}
      {multiDay && data.trend.length > 0 && (
        <section className="mviz-card" style={{ marginTop: 20 }}>
          <h3>Динаміка за авторами</h3>
          <p>{data.trend.length < data.authors.length ? `${data.trend.length} авторів з найбільшою кількістю переглядів` : 'Перегляди кожного автора по днях'}; наведіть на графік, щоб побачити числа за день.</p>
          <TrendChart days={data.days} trend={data.trend} />
        </section>
      )}
    </div>
  )
}
