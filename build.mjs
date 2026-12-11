import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { transform } from 'esbuild'

await mkdir('dist/optimized', { recursive: true })
await cp('public', 'dist', { recursive: true })

// Content hashes make long-lived caching safe across Pages deployments.
// Keep the source pages directly usable in the development server.
async function asset(name, loader, source) {
  const { code, warnings } = await transform(source, {
    loader, minify: true, target: ['es2020', 'safari15'], charset: 'utf8',
  })
  if (warnings.length) throw new Error(JSON.stringify(warnings))
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 12)
  const path = '/optimized/' + name + '.' + hash + '.' + loader
  await writeFile('dist' + path, code)
  return path
}

// Keep all semantic content, JSON-LD, and the tiny early JS class toggle inline.
// Extract ordered styles and the six end-of-document application scripts.
const source = await readFile('index.html', 'utf8')
const styles = /<style(?: id="[^"]+")?>([\s\S]*?)<\/style>/g
const scripts = /<script(?: id="[^"]+")?>([\s\S]*?)<\/script>/g
const split = source.indexOf('</main>')
const page = source.slice(0, split)
const footer = source.slice(split)
const css = [...page.matchAll(styles)].map(match => match[1])
const js = [...footer.matchAll(scripts)].map(match => match[1])
if (!css.length || !js.length || split < 0) throw new Error('Homepage structure has changed')
const sheet = await asset('home', 'css', css.join('\n'))
const script = await asset('home', 'js', js.join('\n;\n'))
const links = '<link rel="stylesheet" href="' + sheet + '">\n<script defer src="' + script + '"></script>'
const html = page.replace(styles, '').replace('</title>', '</title>\n' + links) + footer.replace(scripts, '')
await writeFile('dist/index.html', html)

// Shared styles are cached once across resources, the enquiry form and guides.
const sheets = new Map()
for (const file of ['editorial-library.v1.css', 'agastya-field-exhibits.v1.css', 'ai-enquiry.v1.css']) {
  const path = '/assets/' + file
  sheets.set(path, await asset(file.split('.')[0], 'css', await readFile('public' + path, 'utf8')))
}
async function optimizePages(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + item.name
    if (item.isDirectory()) await optimizePages(path)
    else if (item.name === 'index.html') {
      let body = await readFile(path, 'utf8')
      for (const [original, optimized] of sheets) body = body.replaceAll('href="' + original + '"', 'href="' + optimized + '"')
      await writeFile('dist' + path.slice('public'.length), body)
    }
  }
}
await optimizePages('public')
