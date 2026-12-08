/**
 * Traffic source of a visit, from the referrer host (sent by the browser) or utm_source.
 * Stored as a short key; SOURCE_LABEL / channelOf turn it into a name and a group for reports.
 */

const RULES: [RegExp, string][] = [
  [/^news\.google\./, 'google-news'],
  [/^(www\.)?google\.|^googlequicksearchbox$|^com\.google\.android\.googlequicksearchbox$|^discover\.google/, 'google'],
  [/^gemini\.google\.com$|^bard\.google\.com$/, 'gemini'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)yahoo\.com$/, 'yahoo'],
  [/(^|\.)ecosia\.org$/, 'ecosia'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$|^org\.telegram/, 'telegram'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)viber\.com$|^com\.viber/, 'viber'],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, 'chatgpt'],
  [/(^|\.)perplexity\.ai$/, 'perplexity'],
  [/(^|\.)claude\.ai$/, 'claude'],
  [/(^|\.)copilot\.microsoft\.com$/, 'copilot'],
]

export function classifySource(ref: string | undefined, utm: string | undefined, ownHost: string): string {
  const u = (utm || '').toLowerCase().trim().replace(/[^a-z0-9._-]/g, '').slice(0, 40)
  if (u) {
    for (const [re, key] of RULES) if (re.test(u) || re.test(`${u}.com`)) return key
    return `utm:${u}`
  }
  let host = (ref || '').toLowerCase().trim()
  if (!host) return 'direct'
  host = host.replace(/^android-app:\/\//, '').replace(/^https?:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '').replace(/^(m|l|lm|mobile)\./, '')
  if (!host || !/^[a-z0-9.-]+$/.test(host)) return 'direct'
  const own = ownHost.replace(/^www\./, '').toLowerCase()
  if (own && (host === own || host.endsWith(`.${own}`))) return 'internal'
  for (const [re, key] of RULES) if (re.test(host)) return key
  return `site:${host.slice(0, 70)}`
}

export const SOURCE_LABEL: Record<string, string> = {
  direct: 'Прямі заходи',
  internal: 'Переходи всередині сайту',
  google: 'Google',
  'google-news': 'Google Новини',
  bing: 'Bing',
  duckduckgo: 'DuckDuckGo',
  yahoo: 'Yahoo',
  ecosia: 'Ecosia',
  facebook: 'Facebook',
  instagram: 'Instagram',
  telegram: 'Telegram',
  x: 'X (Twitter)',
  linkedin: 'LinkedIn',
  reddit: 'Reddit',
  youtube: 'YouTube',
  threads: 'Threads',
  viber: 'Viber',
  chatgpt: 'ChatGPT',
  perplexity: 'Perplexity',
  claude: 'Claude',
  gemini: 'Gemini',
  copilot: 'Copilot',
}

export const sourceLabel = (key: string) =>
  SOURCE_LABEL[key] || (key.startsWith('site:') ? key.slice(5) : key.startsWith('utm:') ? `Кампанія: ${key.slice(4)}` : key)

export const CHANNELS = ['Пошук', 'Соцмережі й месенджери', 'ШІ-асистенти', 'Інші сайти', 'Прямі заходи', 'Всередині сайту', 'Кампанії (utm)'] as const
export type Channel = (typeof CHANNELS)[number]

export function channelOf(key: string): Channel {
  if (['google', 'google-news', 'bing', 'duckduckgo', 'yahoo', 'ecosia'].includes(key)) return 'Пошук'
  if (['facebook', 'instagram', 'telegram', 'x', 'linkedin', 'reddit', 'youtube', 'threads', 'viber'].includes(key)) return 'Соцмережі й месенджери'
  if (['chatgpt', 'perplexity', 'claude', 'gemini', 'copilot'].includes(key)) return 'ШІ-асистенти'
  if (key === 'direct') return 'Прямі заходи'
  if (key === 'internal') return 'Всередині сайту'
  if (key.startsWith('utm:')) return 'Кампанії (utm)'
  return 'Інші сайти'
}
