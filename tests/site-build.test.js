import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = path => readFileSync('dist/' + path, 'utf8')
const home = read('index.html')

test('all sitemap pages keep their canonical URL, structured data and local resources', () => {
  const pages = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)]
  assert.ok(pages.length)
  for (const [, url] of pages) {
    const route = new URL(url).pathname.slice(1)
    const html = read(route + 'index.html')
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), url)
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json)
    for (const [, path] of html.matchAll(/(?:href|src)="(\/(?:assets|optimized)\/[^"]+)"/g)) {
      assert.ok(existsSync('dist' + path), url + ' references ' + path)
    }
  }
})

test('architecture links, playback, lazy WebGL and cacheable site assets survive the build', () => {
  const journey = home.slice(home.indexOf('id="ai-and-data"'), home.indexOf('src="/assets/neon-journey.v3.js"'))
  assert.equal([...journey.matchAll(/data-neon-act="/g)].length, 6)
  assert.equal([...journey.matchAll(/<canvas /g)].length, 1)
  assert.match(journey, /class="neon-play"/)
  for (const [, id] of journey.matchAll(/href="#([^"]+)"/g)) {
    assert.equal(home.split('id="' + id + '"').length, 2, id)
  }
  assert.doesNotMatch(home, /neon-three|neon-scene/)
  assert.match(home, /<script defer src="\/optimized\/home\.[a-f0-9]+\.js"/)
  assert.match(home, /href="\/optimized\/home\.[a-f0-9]+\.css"/)
  assert.match(read('_headers'), /\/optimized\/\*\s+Cache-Control: public, max-age=31536000, immutable/)
})
