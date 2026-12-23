import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve, relative, isAbsolute } from 'node:path'
import test from 'node:test'

const read = (file) => readFileSync(file, 'utf8')
const manifest = JSON.parse(read('package.json'))
const artifact = manifest.name + '-' + manifest.version + '.tgz'
const project = 'https://github.com/CyclicRedundancyCHK/dsh-reliability'
const source = 'b5ad4d393d638dd8563e22f7e8a8fca0ce9dba2c'
const blocks = (s) => Array.from(s.matchAll(/^\x60{3}(\w*)\n([\s\S]*?)^\x60{3}$/gm), (m) => [m[1], m[2]])
const links = (s) => Array.from(s.matchAll(/\]\(([^)\n]+)\)/g), (m) => m[1])
const numbered = (s) => Array.from(s.matchAll(/^\| (W?\d+) \|/gm), (m) => m[1])
const normalize = (link) => link.replace(/\.zh(?:-CN)?\.md$/, '.md')

for (const stem of ['README', 'docs/handoff', 'docs/verification', 'docs/reports']) {
  test(stem + ' has matching code examples, references and local files', () => {
    const en = read(stem + '.md')
    const zh = read(stem + '.zh-CN.md')
    assert.deepEqual(blocks(en), blocks(zh))
    const targets = (s) => links(s).slice(1).map(normalize)
    assert.deepEqual(targets(en), targets(zh))
    for (const text of [en, zh]) {
      for (const link of links(text)) {
        const original = link.startsWith(project + '/blob/main/')
        const url = original ? link.slice(project.length + '/blob/main/'.length) : link
        if (url.startsWith('https://')) continue
        const path = resolve(original ? '.' : dirname(stem), url)
        const rel = relative('.', path)
        assert(!rel.startsWith('..') && !isAbsolute(rel))
        assert(statSync(path).isFile(), url)
      }
    }
  })
}

test('the public index has 30 cases and 49 distinct discussions', () => {
  const en = read('docs/reports.md')
  const zh = read('docs/reports.zh-CN.md')
  assert.deepEqual(numbered(en), numbered(zh))
  assert.equal(new Set(numbered(en)).size, 30)
  const refs = links(en)
  assert.equal(new Set(refs.filter((x) => x.includes('/discussions/'))).size, 49)
  assert.equal(refs.filter((x) => x.includes('/blob/' + source + '/')).length, 30)
})

test('installation instructions, host check and source checkout agree with package metadata', () => {
  const workflow = read('.github/workflows/checks.yml')
  for (const text of [read('README.md'), read('docs/verification.md'), workflow]) {
    assert(text.includes(artifact))
    assert(text.includes(manifest.engines.dsh))
  }
  assert(workflow.includes(source))
  assert(read('docs/handoff.md').includes('git switch --detach ' + source))
  assert.equal(read('cordis.patch.yml').trim().split('\n').at(-1).trim(), 'name: ' + manifest.name)
})
