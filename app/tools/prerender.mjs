/**
 * Writes one HTML file for each address, after the build. GitHub Pages then answers every link with a real
 * page, and link previews and search engines see the right title and language. The app takes over from there.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = path.join(root, 'dist')
const site = (process.env.SITE_URL ?? 'https://kenaa.github.io').replace(/\/$/, '')

const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { en } = await vite.ssrLoadModule('/src/i18n/en.ts')
const { dv } = await vite.ssrLoadModule('/src/i18n/dv.ts')
const { namesOf } = await vite.ssrLoadModule('/src/lib/register.ts')
const base = vite.config.base
await vite.close()

const words = { en, dv }
const template = await readFile(path.join(dist, 'index.html'), 'utf8')
const { trees } = JSON.parse(await readFile(path.join(dist, 'data/trees.json'), 'utf8'))

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const url = (lang, page) => site + base + [lang === 'dv' && 'dv', page].filter(Boolean).join('/')

function fill(lang, page, title, description, image, listed = true) {
  const t = words[lang]
  const full = title ? `${title} | ${t.app}` : t.app
  const picture = `${site}${base}${image ?? 'icons/icon-512.png'}`
  const head = [
    listed && `<link rel="canonical" href="${url(lang, page)}" />`,
    listed && `<link rel="alternate" hreflang="en" href="${url('en', page)}" />`,
    listed && `<link rel="alternate" hreflang="dv" href="${url('dv', page)}" />`,
    !listed && `<meta name="robots" content="noindex" />`,
    `<meta property="og:title" content="${escape(full)}" />`,
    `<meta property="og:description" content="${escape(description)}" />`,
    `<meta property="og:image" content="${escape(picture)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
  ].filter(Boolean)
  return template
    .replace('<html lang="en" dir="ltr">', `<html lang="${lang}" dir="${lang === 'dv' ? 'rtl' : 'ltr'}">`)
    .replace(/<title>.*?<\/title>/, () => `<title>${escape(full)}</title>`)
    .replace(/<meta name="description" content=".*?" \/>/, () => `<meta name="description" content="${escape(description)}" />\n    ${head.join('\n    ')}`)
}

async function write(file, html) {
  const target = path.join(dist, file)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, html)
}

const listed = []
for (const lang of ['en', 'dv']) {
  const t = words[lang]
  const folder = lang === 'dv' ? 'dv/' : ''
  const pages = [
    ['register', t['nav.register'], t.tagline],
    ['lost', t['lost.title'], t.tagline],
    ['add', t['nav.add'], t['add.offline']],
    ['about', t['about.title'], t['about.lede']],
    ...trees.map((tree) => [
      `tree/${tree.id}`,
      `${namesOf(tree, lang)[0]?.text ?? t['tree.unidentified']}, ${tree.id}`,
      [tree.place[lang] || tree.place.en || tree.place.dv, t[`status.${tree.status}`]].filter(Boolean).join(lang === 'dv' ? '، ' : '. '),
      tree.photos[0]?.src,
    ]),
  ]
  for (const [page, title, description, image] of pages) {
    await write(`${folder}${page}.html`, fill(lang, page, title, description, image))
    listed.push(url(lang, page))
  }
  listed.push(url(lang, ''))
  for (const page of ['sent', 'waiting']) await write(`${folder}${page}.html`, fill(lang, page, '', t.tagline, null, false))
}
// index.html is left alone, because the offline copy is checked against the file the build made
await write('dv.html', fill('dv', '', '', dv.tagline))
await write('404.html', fill('en', '', en['page.missing'], en.tagline, null, false))

// the old site's two other addresses
const moved = (to) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>${en.app}</title><meta http-equiv="refresh" content="0; url=${base}${to}"><a href="${base}${to}">${en.app}</a></html>\n`
await write('submit.html', moved('add'))

await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((u) => `<url><loc>${escape(u)}</loc></url>`).join('\n')}\n</urlset>\n`)
await write('.nojekyll', '')
console.log(`${listed.length} addresses written`)
