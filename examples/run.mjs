// Run from the root of the pinned source checkout, after installing its dependencies.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'handoff-'))
try {
  const env = {
    DSH_HOME: join(dir, 'home'),
    DSH_AGENTS_HOME: join(dir, 'agents'),
    HOME: dir,
    USERPROFILE: dir,
    DSH_TELEMETRY_DISABLED: '1',
    TEMP: dir,
    TMP: dir,
    TMPDIR: dir,
  }
  for (const k of ['PATH', 'SystemRoot', 'ComSpec', 'PATHEXT', 'LANG']) {
    if (process.env[k]) env[k] = process.env[k]
  }
  const script = fileURLToPath(new URL('./handoff.mjs', import.meta.url))
  const result = spawnSync(process.execPath, ['--import', 'tsx', script], {
    env,
    stdio: 'inherit',
    windowsHide: true,
    timeout: 180000,
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
}
