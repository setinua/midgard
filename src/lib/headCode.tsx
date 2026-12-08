import React from 'react'

/**
 * «Налаштування → Код у <head> на всіх сторінках»: the admin pastes a snippet a service asks to put between
 * <head></head> (e.g. the Google AdSense site code). Only <script>, <meta> and <link> tags are kept, rendered as real
 * elements in the server HTML of every page (so crawlers such as the AdSense site check see them). Anything else
 * (comments, <style>, <iframe>, text) is ignored. The field is editable by administrators only.
 */

type Tag = { tag: 'script' | 'meta' | 'link'; attrs: Record<string, string | true>; body?: string }

const ATTR_NAMES: Record<string, string> = {
  crossorigin: 'crossOrigin',
  referrerpolicy: 'referrerPolicy',
  nomodule: 'noModule',
  'http-equiv': 'httpEquiv',
  charset: 'charSet',
  class: 'className',
  fetchpriority: 'fetchPriority',
  hreflang: 'hrefLang',
  imagesizes: 'imageSizes',
  imagesrcset: 'imageSrcSet',
}

function parseAttrs(raw: string): Record<string, string | true> {
  const attrs: Record<string, string | true> = {}
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    const name = m[1].toLowerCase()
    if (name.startsWith('on')) continue // no inline event handlers
    const value = m[2] ?? m[3] ?? m[4]
    attrs[name] = value === undefined ? true : value
  }
  return attrs
}

export function parseHeadCode(raw?: string | null): Tag[] {
  if (!raw?.trim()) return []
  const code = raw.replace(/<!--[\s\S]*?-->/g, '')
  const tags: Tag[] = []
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>|<(meta|link)\b([^>]*?)\/?>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(code))) {
    if (m[1] !== undefined) tags.push({ tag: 'script', attrs: parseAttrs(m[1]), body: m[2].trim() || undefined })
    else tags.push({ tag: m[3].toLowerCase() as 'meta' | 'link', attrs: parseAttrs(m[4]) })
  }
  return tags
}

/** True when the head code already loads the AdSense script (then banner places must not load it a second time). */
export const headLoadsAdsense = (raw?: string | null) =>
  parseHeadCode(raw).some((t) => t.tag === 'script' && typeof t.attrs.src === 'string' && t.attrs.src.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'))

export function HeadCode({ code }: { code?: string | null }) {
  const tags = parseHeadCode(code)
  if (!tags.length) return null
  return (
    <>
      {tags.map((t, i) => {
        const props: Record<string, unknown> = { key: `head-code-${i}` }
        for (const [k, v] of Object.entries(t.attrs)) props[ATTR_NAMES[k] || k] = v === true ? (k.startsWith('data-') ? '' : true) : v
        if (t.tag === 'script') {
          if (t.body) props.dangerouslySetInnerHTML = { __html: t.body }
          return React.createElement('script', props)
        }
        return React.createElement(t.tag, props)
      })}
    </>
  )
}
