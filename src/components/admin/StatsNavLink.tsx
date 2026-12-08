import React from 'react'

/** Link to «Статистика переглядів» at the end of the admin sidebar. */
export function StatsNavLink() {
  return (
    <a href="/admin/statystyka" className="nav__link" style={{ display: 'block', padding: '6px 0', marginTop: 12, fontWeight: 600 }}>
      <span className="nav__link-label">📊 Статистика переглядів</span>
    </a>
  )
}

/** The same link as a block at the top of the admin home page. */
export function StatsDashboardLink() {
  return (
    <a
      href="/admin/statystyka"
      style={{ display: 'inline-block', margin: '0 0 8px', padding: '14px 18px', border: '1px solid var(--theme-elevation-150)', borderRadius: 4, background: 'var(--theme-elevation-50)', color: 'var(--theme-text)', textDecoration: 'none', fontWeight: 600 }}
    >
      📊 Статистика переглядів — матеріали й автори за період →
    </a>
  )
}
