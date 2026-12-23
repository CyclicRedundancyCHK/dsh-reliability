// Exercise an unmodified DSH CLI, a disposable Web profile and the packed plugin.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [bin, tarball] = process.argv.slice(2)
assert(bin && tarball, 'Pass the DSH CLI entry file and the plugin .tgz')
const cli = resolve(bin)
const artifact = resolve(tarball)
assert(existsSync(cli) && existsSync(artifact))
const root = mkdtempSync(join(tmpdir(), 'title-test-'))
const workspace = join(root, 'work')
mkdirSync(workspace)

function run(home, args) {
  const env = {
    DSH_HOME: home,
    DSH_AGENTS_HOME: join(root, 'agents'),
    DSH_TELEMETRY_DISABLED: '1',
    DEEPSEEK_BASE_URL: 'http://127.0.0.1:1',
    CI: 'true',
  }
  for (const k of [
    'PATH',
    'HOME',
    'USERPROFILE',
    'SystemRoot',
    'ComSpec',
    'PATHEXT',
    'APPDATA',
    'LOCALAPPDATA',
    'PNPM_HOME',
    'TEMP',
    'TMP',
    'LANG',
  ]) {
    if (process.env[k]) env[k] = process.env[k]
  }
  const child = spawn(process.execPath, [cli, ...args], {
    env,
    cwd: workspace,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8')
    stream.on('data', (data) => {
      output = (output + data).slice(-65536)
    })
  }
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', resolve)
  })
  return {
    child,
    exit,
    output: () => output,
    async stop() {
      if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL')
      await exit
    },
  }
}

async function manage(home, verb, target) {
  const proc = run(home, ['plugin', '--profile', 'web', verb, target])
  const timeout = setTimeout(() => proc.child.kill('SIGKILL'), 120000)
  try {
    assert.equal(await proc.exit, 0, 'Plugin command failed during ' + verb)
  } finally {
    clearTimeout(timeout)
  }
}

async function web(home, test) {
  const proc = run(home, ['--profile', 'web', '--no-open', '--port', '0'])
  try {
    const deadline = Date.now() + 45000
    while (Date.now() < deadline && proc.child.exitCode === null) {
      const address = /dsh web: (http:\/\/[^\s]+)/u.exec(proc.output())?.[1]
      if (!address) {
        await sleep(50)
        continue
      }
      const url = new URL(address)
      assert(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
      const auth = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
      const cookie = auth.headers.get('set-cookie')?.split(';', 1)[0]
      assert(cookie, 'Missing Web cookie')
      await auth.body?.cancel()
      return await test(async (method, args) => {
        const response = await fetch(new URL('/api/' + method, url), {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
          headers: { 'content-type': 'application/json', cookie },
          body: JSON.stringify({
            type: 'client-request',
            rpcId: randomUUID(),
            method,
            payload: { args },
          }),
        })
        const { result } = await response.json()
        assert(result?.ok, 'Host rejected ' + method)
        return result.value
      })
    }
    throw new Error('Web startup failed')
  } finally {
    await proc.stop()
  }
}

function snapshot(home, sessionId) {
  const file = readdirSync(home, { recursive: true, withFileTypes: true }).find(
    (f) =>
      f.isFile() &&
      f.parentPath.endsWith(join('session_projcache', 'sessions')) &&
      f.name.includes(sessionId),
  )
  if (!file) return ''
  return readFileSync(join(file.parentPath, file.name), 'utf8')
}

async function waitFor(check, limit) {
  const start = performance.now()
  while (!check()) {
    assert(performance.now() - start < limit, 'Timed out waiting for checkpoint')
    await sleep(20)
  }
}

async function trial(label, home, expected) {
  const title = 'Checkpoint ' + randomUUID()
  let sessionId
  await web(home, async (rpc) => {
    const {
      workspace: { workspaceId },
    } = await rpc('workspace/create', { request: { path: workspace } })
    assert(workspaceId)
    const result = await rpc('session/create', { request: { workspaceId } })
    sessionId = result.sessionId
    assert(sessionId)
    await waitFor(() => snapshot(home, sessionId), 5000)
    const start = performance.now()
    const accepted = await rpc('session/rename', { request: { sessionId, title } })
    assert.equal(accepted.title, title)
    await sleep(1000)
    assert(performance.now() - start < 4500, 'Trial exceeded the observation window')
    const hit = snapshot(home, sessionId).includes(title)
    console.log(label, 'title in checkpoint at one second:', hit)
    assert.equal(hit, expected)
  })
  await web(home, async (rpc) => {
    const { items } = await rpc('session/list', { _request: {} })
    const row = items.find((item) => item.sessionId === sessionId)
    assert(row, 'Missing session after restart')
    assert.equal(row.projections?.kind, 'cached')
    const hit = row.projections.values.title === title
    console.log(label, 'title in first list after forced stop:', hit)
    assert.equal(hit, expected)
  })
}

try {
  await trial('stock', join(root, 'stock'), false)
  const home = join(root, 'plugin')
  await manage(home, 'add', artifact)
  await trial('installed', home, true)
  await manage(home, 'remove', 'dsh-title-checkpoint')
  await trial('removed', home, false)
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 4 })
}
