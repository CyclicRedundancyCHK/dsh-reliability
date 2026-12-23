/** Host-only Cordis plugin. The host owns the journal and the cache schema. */
export const inject = ['sessions', 'sessionProjectionCache']

export function apply(ctx) {
  // Coalesce same-tick edits and allow at most one outstanding write per session.
  const pending = new Map()
  let closed = false

  async function drain(session, state) {
    try {
      while (state.dirty && !closed) {
        state.dirty = false
        try {
          if (ctx.sessions.get(session.id) !== session) return
          await ctx.sessionProjectionCache.write(session)
        } catch {
          // Cache I/O is best effort. Never log a title, a session identifier or a path.
          console.warn('[dsh-title-checkpoint] Checkpoint failed. Check storage availability.')
        }
      }
    } finally {
      pending.delete(session)
    }
  }

  ctx.on('session/event', (session, event) => {
    if (closed || event.type !== 'session/title') return
    const state = pending.get(session)
    if (state) {
      state.dirty = true
      return
    }

    // Finish dispatch to the host's projection listeners before taking the snapshot.
    const next = { dirty: true, done: null }
    pending.set(session, next)
    next.done = Promise.resolve().then(() => drain(session, next))
  })

  ctx.effect(
    () => async () => {
      closed = true
      await Promise.allSettled([...pending.values()].map((state) => state.done))
    },
    'dsh-title-checkpoint.drain',
  )
}
