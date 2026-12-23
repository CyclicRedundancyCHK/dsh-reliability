import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { apply, inject } from '../src/index.js'

function host(write) {
  let listener, stop
  const active = new Map()
  const context = {
    sessions: active,
    sessionProjectionCache: { write },
    on(type, fn) {
      assert.equal(type, 'session/event')
      listener = fn
    },
    effect(start) {
      stop = start()
    },
  }
  apply(context)
  function attach(id) {
    const session = { id }
    active.set(id, session)
    return session
  }
  const session = attach('a')
  const title = (target = session) => listener(target, { type: 'session/title' })
  return { active, attach, title, session, stop, listener }
}

test('ignore ordinary events and combine edits after synchronous projection listeners', async () => {
  assert.deepEqual(inject, ['sessions', 'sessionProjectionCache'])
  const writes = []
  const h = host((s) => writes.push(s.name))
  for (const type of ['turn/end', 'tool/call', 'session/created', 'assistant/message']) {
    h.listener(h.session, { type })
  }
  await tick()
  assert.deepEqual(writes, [])
  h.title()
  h.session.name = 'first'
  h.title()
  h.session.name = 'last'
  assert.deepEqual(writes, [])
  await tick()
  assert.deepEqual(writes, ['last'])
  await h.stop()
})

test('serialize per session while letting unrelated writes proceed', async () => {
  const gate = Promise.withResolvers()
  const writes = []
  const h = host((s) => {
    writes.push(s.id)
    if (writes.length === 1) return gate.promise
  })
  h.title()
  await tick()
  h.title()
  h.title()
  h.title(h.attach('b'))
  await tick()
  assert.deepEqual(writes, ['a', 'b'])
  gate.resolve()
  await tick()
  assert.deepEqual(writes, ['a', 'b', 'a'])
  await h.stop()
})

test('ignore detached or replaced instances even when an identifier is reused', async () => {
  const writes = []
  const h = host((s) => writes.push(s))
  h.title()
  const current = h.attach('a')
  h.title(current)
  h.title(h.attach('b'))
  h.active.delete('b')
  await tick()
  assert.equal(writes.length, 1)
  assert.equal(writes[0], current)
  await h.stop()
})

test('teardown skips queued edits, waits for current I/O and blocks new work', async () => {
  const gate = Promise.withResolvers()
  let count = 0
  const h = host(() => {
    count++
    return gate.promise
  })
  h.title()
  await tick()
  h.title()
  h.title(h.attach('b'))
  let done = false
  const closing = h.stop().then(() => {
    done = true
  })
  await tick()
  assert.equal(done, false)
  gate.resolve()
  await closing
  h.title()
  await tick()
  assert.equal(count, 1)
})

test('contain sync and async failures without exposing the payload or blocking a later edit', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  let count = 0
  const h = host(() => {
    count++
    if (count === 1) throw Error('private content')
    if (count === 2) return Promise.reject(Error('local details'))
  })
  for (let i = 0; i < 3; i++) {
    h.title()
    await tick()
  }
  await h.stop()
  assert.equal(count, 3)
  assert.equal(warn.mock.calls.length, 2)
  for (const call of warn.mock.calls) {
    assert.deepEqual(call.arguments, [
      '[dsh-title-checkpoint] Checkpoint failed. Check storage availability.',
    ])
  }
})
