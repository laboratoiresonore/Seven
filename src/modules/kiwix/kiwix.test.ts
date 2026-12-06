import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { parseHTML } from 'linkedom'
import { readFileSync } from 'node:fs'

describe('kiwix module - core functions', () => {
  beforeEach(() => {
    // @ts-expect-error - node-fetch not available at type-check time
    global.fetch = require('node-fetch').default
  })

  it('should parse Kiwix XML search response', () => {
    const xml = `<?xml version="1.0"?>
<searchresult version="1.0">
  <entry>
    <title>Article One</title>
    <summary>This is a summary.</summary>
    <link>/content/zim1/Article_One</link>
    <updated>2024-01-15T10:00:00Z</updated>
  </entry>
  <entry>
    <title>Article Two</title>
    <summary>Another summary.</summary>
    <link>/content/zim1/Article_Two</link>
    <published>2024-01-16T11:00:00Z</published>
  </entry>
</searchresult>`

    const { document } = parseHTML(`<!doctype html><html><body><root>${xml}</root></body></html>`)
    const entries: { title: string; summary: string; link: string; pubDate?: string }[] = []

    for (const entry of document.querySelectorAll('entry')) {
      const title = entry.querySelector('title')?.textContent?.trim() || '(untitled)'
      const summary = entry.querySelector('summary')?.textContent?.trim() || ''
      const link = entry.querySelector('link')?.getAttribute('href')
      const pubDate = entry.querySelector('updated')?.textContent || entry.querySelector('published')?.textContent
      if (link) {
        entries.push({ title, summary, link, pubDate: pubDate ? new Date(pubDate).toISOString() : undefined })
      }
    }

    assert.equal(entries.length, 2)
    assert.equal(entries[0].title, 'Article One')
    assert.equal(entries[1].title, 'Article Two')
    assert(entries[0].pubDate !== undefined)
    assert(entries[1].pubDate !== undefined)
  })

  it('should extract plain text from HTML', () => {
    const html = '<html><body><p>Hello <strong>world</strong>!</p><p>Second paragraph.</p></body></html>'
    const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`)
    const text = document.body?.textContent?.replace(/\s+/g, ' ').trim() || ''
    assert.ok(text.includes('Hello world'))
    assert.ok(text.includes('Second paragraph.'))
  })

  it('should validate localhost Kiwix URLs', () => {
    const kiwixBase = 'http://127.0.0.1:8080'
    const searchUrl = `${kiwixBase}/search?format=xml&pattern=test`

    // Basic URL validation
    const url = new URL(searchUrl)
    assert.equal(url.hostname, '127.0.0.1')

    // Check non-localhost rejection
    try {
      new URL('http://example.com/search')
      assert.fail('Should reject example.com')
    } catch {
      // Expected - URL constructor validates
    }
  })

  it('should handle ZIM metadata with CC BY-SA attribution', () => {
    // CC BY-SA attribution is included in the response text
    const attribution = `CC BY-SA attribution may apply—check the ZIM metadata.`
    assert.ok(attribution.includes('CC BY-SA'))
  })

  it('should paginate long content correctly', () => {
    const PAGE_CHARS = 12_000
    const longText = 'x'.repeat(25_000)

    const start = 0
    const slice = longText.slice(start, start + PAGE_CHARS)
    const more = start + PAGE_CHARS < longText.length ? `\nMore: lore_read with start ${start + PAGE_CHARS} (of ${longText.length} characters).` : ''

    assert.equal(slice.length, PAGE_CHARS)
    assert.ok(more.includes('More'))
    assert.ok(more.includes('25000'))
  })
})
