// Writes the standalone index.html. node src/build.mjs (fetches esbuild with npx)
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = (f) => fileURLToPath(new URL(f, import.meta.url))
const js = execFileSync('npx', ['--yes', 'esbuild@0.25.0', here('page.mjs'), '--bundle', '--minify', '--format=esm', '--charset=utf8'], { encoding: 'utf8', maxBuffer: 1e8 })
const html = readFileSync(here('page.html'), 'utf8').replace('/*MOTION*/', () => readFileSync(here('motion.css'), 'utf8')).replace('/*SCRIPT*/', () => js.replaceAll('</script', '<\\/script'))
writeFileSync(here('../index.html'), html)
console.log(`index.html ${(html.length / 1000).toFixed(0)} kB`)
