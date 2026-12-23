// Independent keyless wire-level decisions using the pinned pi-ai + DeepSeek production adapters.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { subscribe } from 'node:diagnostics_channel'
import { Socket } from 'node:net'
import { simulate } from './offline-sse.mjs'

const src = (file) => import(pathToFileURL(resolve(file)).href)
const stats = { A: 0, B: 0, network: 0, restores: 0 }
let rule = ''
if (process.env.OPENAI_API_KEY || process.env.DEEPSEEK_API_KEY)
  throw Error('Run the isolated example via run.mjs')
// This process is single-use. Reject connection attempts even if an adapter bypasses fetch.
Socket.prototype.connect = function () {
  stats.network++
  throw Error('No TCP in fixture')
}
for (const channel of ['undici:request:create', 'http.client.request.start'])
  subscribe(channel, () => {
    stats.network++
  })
function check(pass, name) {
  if (!pass) {
    rule ||= name
    throw Error('Handoff assertion failed')
  }
}
const hash = (x) => createHash('sha256').update(x).digest('hex')

const primary = { provider: 'openai', model: 'gpt-6.3-astra', reasoningEffort: 'medium' }
const backup = { provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: 'high' }
const A = 'read_test_receipt',
  B = 'verify_test_receipt'
const toolText = (m) =>
  m.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
let state
const blocked = async () => {
  rule ||= 'unexpected_request'
  throw new Error('offline only')
}
globalThis.fetch = blocked
const { Context } = await src('vendor/cordis/src/index.ts')
const { mountAgentLoopTestDependencies } = await src(
  'packages/test-support/agent-loop-testkit/src/index.ts',
)
const { defineContentToolFixture } = await src('packages/test-support/tool-testkit/src/index.ts')
const { default: AgentLoop } = await src('packages/core/agent-loop/src/index.ts')
const { createUserMessage } = await src('packages/llm/llm/src/index.ts')
const Retry = await src('packages/llm/llm-retry/src/index.ts')
const { PiAiAdapter } = await src('packages/llm/llm-pi-ai/src/adapter.ts')
const { resolveProfiles } = await src('packages/llm/llm-pi-ai/src/config.ts')
const { memoryAuth } = await src('packages/llm/llm-pi-ai/tests/auth-double.ts')
const { DeepSeekAdapter, resolveAdapterOptions } = await src('packages/llm/llm-deepseek/src/index.ts')
const retries = {
  mode: 'normal',
  maxRetries: 1,
  backoff: { initialDelayMs: 1, maxDelayMs: 1, maxRetryAfterMs: 1000, jitterRatio: 0 },
}
const profiles = resolveProfiles({
  openai: {
    apiKeyEnv: 'FIXTURE',
    baseURL: 'https://api.openai.com/v1',
    transport: 'sse',
    retryPolicy: retries,
    models: [
      {
        id: primary.model,
        name: 'Astra test',
        contextWindow: 1050000,
        input: ['text'],
        maxTokens: 2048,
        reasoningEfforts: { medium: 'medium' },
      },
    ],
  },
})
const options = resolveAdapterOptions({
  baseURL: 'https://api.deepseek.com/anthropic',
  thinking: 'enabled',
  reasoningEffort: 'low',
  retryPolicy: retries,
  models: [
    {
      id: backup.model,
      contextWindow: 1048576,
      inputModalities: ['text'],
      systemPromptUpdate: 'in-history',
      toolUpdate: 'addition-only',
    },
  ],
})
function lateQuota(model, type) {
  const prefix = [{ type: 'response.created', response: { id: 'late-lab', model } }]
  const item =
    type === 'tool'
      ? { type: 'function_call', call_id: 'late_call', id: 'late_i', name: A, arguments: '{}' }
      : type === 'reasoning'
        ? { type: 'reasoning', id: 'rs_late', summary: [{ type: 'summary_text', text: 'late-private' }] }
        : {
            type: 'message',
            id: 'late_msg',
            role: 'assistant',
            content: [{ type: 'output_text', text: 'partial', annotations: [] }],
          }
  prefix.push({ type: 'response.output_item.added', output_index: 0, item })
  if (type === 'tool')
    prefix.push({
      type: 'response.function_call_arguments.delta',
      output_index: 0,
      item_id: item.id,
      delta: '{',
    })
  if (type === 'reasoning')
    prefix.push(
      {
        type: 'response.reasoning_summary_part.added',
        output_index: 0,
        summary_index: 0,
        part: { type: 'summary_text', text: '' },
      },
      {
        type: 'response.reasoning_summary_text.delta',
        output_index: 0,
        summary_index: 0,
        delta: 'partial',
      },
    )
  if (type === 'text')
    prefix.push(
      {
        type: 'response.content_part.added',
        output_index: 0,
        content_index: 0,
        item_id: item.id,
        part: { type: 'output_text', text: '', annotations: [] },
      },
      {
        type: 'response.output_text.delta',
        output_index: 0,
        content_index: 0,
        item_id: item.id,
        delta: 'partial',
      },
    )
  prefix.push({
    type: 'response.failed',
    response: {
      id: 'late-lab',
      model,
      status: 'failed',
      error: { code: 'insufficient_quota', message: 'Synthetic quota response' },
    },
  })
  const data = prefix.map((r) => 'event: ' + r.type + '\ndata: ' + JSON.stringify(r) + '\n\n').join('')
  return new Response(data, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}
// Synthetic counterexamples and positive controls. The phrases are test data,
// not captures of live API responses. A fresh session is used for every case.
const hard = [
  'insufficient_quota',
  'credit_balance_exhausted',
  'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'api_key_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
  'quota_exhausted',
  'insufficient_credits',
  'insufficient_balance',
  'quota_exceeded',
]
const trials = [
  ...hard.map((code) => ({
    id: 'quota-' + code,
    kind: 'switch',
    code,
    message: 'No current allowance',
  })),
  {
    id: 'quota-402',
    kind: 'switch',
    code: 'insufficient_balance',
    message: 'Payment required',
    status: 402,
  },
  {
    id: 'quota-billing',
    kind: 'switch',
    message: 'You exceeded your current quota, please check your plan and billing details.',
  },
  { id: 'quota-text', kind: 'switch', message: 'Account balance depleted.' },
  {
    id: 'quota-spend-reference',
    kind: 'switch',
    code: 'project_spend_limit_exceeded',
    message: 'Project spend limit reached, current TPM 6.',
  },
  {
    id: 'quota-insufficient-reference',
    kind: 'switch',
    code: 'insufficient_quota',
    message: 'Insufficient quota for this project. Refer to RPM rules.',
  },
  ...[
    'rate_limit_exceeded',
    'rate_limit_error',
    'too_many_requests',
    'slow_down',
    'throttled_error',
  ].map((code) => ({
    id: 'rate-direct-' + code,
    kind: 'stay',
    code,
    message: 'insufficient_quota previously seen',
  })),
  {
    id: 'rate-direct-type',
    kind: 'stay',
    type: 'rate_limit_error',
    code: 'quota_exceeded',
    message: 'Quota exceeded.',
  },
  {
    id: 'rate-body-nested',
    kind: 'stay',
    extra: { upstream: { code: 'insufficient_quota' } },
    message: 'Try later',
  },
  { id: 'rate-truncated', kind: 'stay', raw: '{"error":{"message":"insufficient_quota"' },
  ...[
    'RPM',
    'TPM',
    'RPD',
    'TPD',
    'IPM',
    'RPS',
    'TPS',
    'requests per day',
    'tokens per day',
    'requests per hour',
    'tokens per minute',
    'requests per 60 seconds',
    'tokens per 1 minute',
    'tokens per 10 minutes',
    'images per minute',
    'requests / minute',
    'requests/min',
    'requests per 24 hours',
    'requests per 1 day',
    'tokens per 2 seconds',
    'requests per sec',
    'tokens per min',
  ].map((unit, i) => ({
    id: 'window-' + i,
    kind: 'stay',
    unit,
    message: 'Quota exceeded for ' + unit + '. Limit reached.',
  })),
  ...[
    'RPD',
    'TPD',
    'RPM',
    'TPM',
    'IPM',
    'requests per minute',
    'requests per day',
    'tokens per 60 seconds',
  ].map((unit, i) => ({
    id: 'window-generic-' + i,
    kind: 'stay',
    unit,
    message: 'Quota exceeded for ' + unit + '.',
    code: 'quota_exceeded',
  })),
  ...[400, 401, 403, 404, 409, 413, 422, 500, 502, 503, 504].map((status) => ({
    id: 'not-quota-' + status,
    status,
    kind: 'reject',
    message: 'Quota exceeded.',
    code: 'insufficient_quota',
  })),
  ...['text', 'tool', 'reasoning'].map((block) => ({ id: 'late-' + block, kind: 'late', block })),
  {
    id: 'early-queue',
    kind: 'switch',
    seed: 'failed',
    code: 'insufficient_quota',
    message: 'Insufficient quota.',
  },
  {
    id: 'early-stream',
    kind: 'switch',
    seed: 'failed',
    code: 'insufficient_quota',
    message: 'Unknown error.',
  },
  {
    id: 'early-usage',
    kind: 'switch',
    seed: 'failed',
    code: 'organization_usage_limit_exceeded',
    message: 'No further requests.',
  },
  {
    id: 'early-window',
    kind: 'stay',
    seed: 'failed',
    code: 'rate_limit_exceeded',
    message: 'Quota exceeded.',
  },
  {
    id: 'early-window-generic',
    kind: 'stay',
    seed: 'failed',
    code: 'quota_exceeded',
    message: 'TPD quota exceeded.',
  },
  { id: 'early-slow', kind: 'stay', seed: 'failed', code: 'slow_down', message: 'Quota exceeded.' },
  { id: 'early-direct', kind: 'switch', seed: 'error', code: 'insufficient_quota', message: 'Blocked.' },
  {
    id: 'early-direct-window',
    kind: 'stay',
    seed: 'error',
    code: 'rate_limit_exceeded',
    message: 'Quota exceeded.',
  },
  {
    id: 'early-direct-slow',
    kind: 'stay',
    seed: 'error',
    code: 'slow_down',
    message: 'Quota exceeded.',
  },
]
function injectCase(c) {
  if (c.block) return lateQuota(primary.model, c.block)
  if (c.seed) {
    const error = { code: c.code, message: c.message, type: c.type }
    const out = [
      { type: 'response.created', response: { id: 'resp_guard', model: primary.model } },
      c.seed === 'failed'
        ? {
            type: 'response.failed',
            response: { id: 'resp_guard', model: primary.model, status: 'failed', error },
          }
        : { ...error, type: 'error' },
    ]
    const data = out
      .map((item) => 'event: ' + item.type + '\ndata: ' + JSON.stringify(item) + '\n\n')
      .join('')
    return new Response(data, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  return new Response(
    c.raw ?? JSON.stringify({ error: { code: c.code, type: c.type, message: c.message, ...c.extra } }),
    { status: c.status ?? 429, headers: { 'content-type': 'application/json', 'retry-after-ms': '1' } },
  )
}
async function fixture(input, init) {
  const req = new Request(input, init)
  const s = state
  const turn = s.position.turn
  const stage =
    turn === 2
      ? 'next'
      : s.http.length === 0
        ? 'first'
        : s.http.length === 1
          ? 'inject'
          : req.url.startsWith('https://api.deepseek.com/')
            ? s.b
              ? 'finish'
              : 'handoff'
            : 'retry'
  check(stage && req.method === 'POST', 'unscheduled_fetch')
  const text = await req.text()
  const body = JSON.parse(text)
  const isDS = ['handoff', 'finish'].includes(stage)
  check(
    req.url ===
      (isDS ? 'https://api.deepseek.com/anthropic/v1/messages' : 'https://api.openai.com/v1/responses'),
    'endpoint',
  )
  check(body.model === (isDS ? backup : primary).model, 'model')
  check(s.position.turn === s.turn + (stage === 'next' ? 1 : 0), 'fetch_turn')
  if (isDS) {
    check(body.thinking?.type === 'enabled' && body.output_config?.effort === 'high', 'thinking')
    check(
      !text.includes('offline-private') &&
        !text.includes('rs_lab') &&
        !text.includes('late-private') &&
        !text.includes('rs_late'),
      'no_foreign_reasoning',
    )
    check(
      body.tools.length === 1 &&
        body.tools.every((t) => t.name !== A) &&
        body.tools.some((t) => t.name === B),
      'no_A_in_tools',
    )
    const blocks = body.messages.flatMap((m) => m.content)
    const found = blocks.filter((b) => b.type === 'text' && b.text.includes(s.a))
    check(found.length === 1 && found[0].text.startsWith('Harness handoff data '), 'receipt_once')
    if (stage === 'finish') check(text.includes(s.b) && text.includes('offline-native'), 'native_replay')
  } else {
    check(!text.includes('offline-native') && !text.includes('fixture-native'), 'no_backup_reasoning')
    check(body.reasoning?.effort === 'medium', 'astra_medium')
    if (stage === 'next')
      check(
        body.tools.some((t) => t.name === A) && body.tools.some((t) => t.name === B),
        'primary_tools_returned',
      )
  }
  s.http.push(stage)
  check(s.http.length <= 5, 'at_most_five')
  if (stage === 'inject') {
    check(s.a && !s.b && text.includes(s.a) && s.position.step === 2, 'before_switch')
    return injectCase(s.sample)
  }
  if (stage === 'retry') check(s.http.join() === 'first,inject,retry', 'one_retry')
  return simulate(stage === 'retry' ? 'next' : stage, body.model, s.a, s.b, req.signal)
}
globalThis.fetch = fixture
async function runTest(c) {
  const ctx = new Context()
  const s = (state = {
    sample: c,
    turn: 1,
    http: [],
    actions: [],
    lateType: c.block,
    blocks: 0,
    visibleDelta: false,
  })
  try {
    await mountAgentLoopTestDependencies(ctx)
    ctx.on('agent/request', async (e, next) => {
      s.position = { turn: e.turn, step: e.step }
      return next()
    })
    ctx.on('agent/request-error', async (e, next) => {
      const action = await next()
      s.actions.push({
        code: e.failure.code,
        status: e.failure.status,
        canFailover: e.canFailover,
        action: action?.kind ?? 'none',
      })
      return action
    })

    ctx.on('agent/assistant-stream', ({ frame }) => {
      if (state?.lateType && frame.type === 'chunk') {
        const c = frame.chunk
        if (c.type === 'block-start') state.blocks++
        if (state.lateType === 'reasoning' && c.type === 'reasoning-delta' && c.text === 'partial')
          state.visibleDelta = true
        if (state.lateType === 'tool' && c.type === 'tool-call-delta' && c.argumentsDelta === '{')
          state.visibleDelta = true
        if (state.lateType === 'text' && c.type === 'text-delta' && c.text === 'partial')
          state.visibleDelta = true
      }
    })
    await ctx.plugin(Retry, {
      quotaFailover: {
        primary: { provider: primary.provider, model: primary.model },
        backup,
        handoffToolResults: [A],
      },
    })
    await ctx.plugin(AgentLoop, { agents: [] })
    const pi = new PiAiAdapter({
      profiles: () => profiles,
      resolveApiKey: async () => 'fixture-only',
      auth: memoryAuth(),
    })
    const deep = new DeepSeekAdapter({
      options: () => options,
      resolveUserId: () => undefined,
      prepareExtensions: async () => ({ fields: {}, accept: async () => {} }),
      resolveAuth: async () => ({ headers: { 'x-api-key': 'fixture-only' } }),
    })
    ctx.effect(() => ctx.llm.registerAdapter([primary.provider], pi))
    ctx.effect(() => ctx.llm.registerAdapter([backup.provider], deep))
    ctx.effect(() =>
      ctx.tools.register(
        defineContentToolFixture({
          name: A,
          description: 'Synthetic read',
          parameters: {},
          execute: async () => {
            check(state.http.at(-1) === 'first' && !state.a && !state.b, 'one_a')
            stats.A++
            state.a = 'A-' + randomUUID()
            return [{ type: 'text', text: state.a }]
          },
        }),
      ),
    )
    ctx.effect(() =>
      ctx.tools.register(
        defineContentToolFixture({
          name: B,
          description: 'Synthetic check',
          parameters: { receipt: { type: 'string', required: true } },
          execute: async (args) => {
            check(
              state.http.at(-1) === 'handoff' && state.a && args.receipt === state.a && !state.b,
              'one_b_matches_a',
            )
            stats.B++
            state.b = 'B-' + randomUUID()
            return [{ type: 'text', text: state.b }]
          },
        }),
      ),
    )
    const id = randomUUID()
    const agent = await ctx.agentLoop.create(id, { ...primary, maxTokens: 2048 })
    const issue = async (turn, input) => {
      const before = agent.session.snapshotEvents()
      const original = hash(JSON.stringify(before))
      agent.followup(
        createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: input }] }),
      )
      let timer
      try {
        await Promise.race([
          agent.whenIdle(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error('timeout')), 20000)
          }),
        ])
      } finally {
        clearTimeout(timer)
      }
      const events = agent.session.snapshotEvents()
      const recent = events.slice(before.length)
      const select = (type) => recent.filter((e) => e.type === type)
      check(
        agent.session.id === id && hash(JSON.stringify(events.slice(0, before.length))) === original,
        'prefix',
      )
      check(
        select('turn/end').length === 1 &&
          select('turn/start').length === 1 &&
          recent.every((e) => e.data.turn == null || e.data.turn === turn),
        'one_turn',
      )
      check(!JSON.stringify(recent).includes('Harness handoff data '), 'unmodified_session')
      return {
        end: select('turn/end')[0].data.reason.kind,
        executed: select('tool/call').map((e) => e.data.name),
        providers: select('assistant/message').map((e) => e.data.message.source.provider),
        answer: toolText(select('assistant/message').at(-1).data.message),
      }
    }
    const result = await issue(1, 'Use synthetic tools, stage 1')
    const next = await issue(2, 'Reply with NEXT_OK only')
    check(
      !rule &&
        s.a &&
        next.providers.join() === 'openai' &&
        next.answer === 'NEXT_OK' &&
        next.executed.length === 0 &&
        next.end === 'completed',
      'restored',
    )
    check(s.actions.length === 1, 'one_recovery')
    const sw = result.providers.includes(backup.provider)
    check(s.http[0] === 'first' && s.http[1] === 'inject' && s.http.at(-1) === 'next', 'request_order')
    check(result.executed.join() === (sw ? [A, B] : [A]).join(), 'executed_once')
    if (sw)
      check(
        s.b &&
          s.b === result.answer &&
          s.http.join() === 'first,inject,handoff,finish,next' &&
          result.end === 'completed',
        'verified_return',
      )
    else
      check(
        !s.b && ['first,inject,next', 'first,inject,retry,next'].includes(s.http.join()),
        'no_replay',
      )
    if (c.block) check(s.blocks > 0 && s.visibleDelta, 'partial_delivered')
    const a = s.actions[0]
    const ok =
      sw === (c.kind === 'switch') &&
      (!sw || (a.code === 'QUOTA' && a.action === 'failover')) &&
      (c.kind !== 'late' || (!a.canFailover && a.action === 'none')) &&
      (c.kind !== 'stay' || c.seed || (a.code === 'RATE_LIMIT' && a.action === 'retry'))
    if (!ok) console.error('Unexpected decision', c.id)
    if (c.id === 'quota-insufficient_quota' && ok)
      console.log(
        'Simulated quota | turn 1: OpenAI / A once -> DeepSeek (thinking high) / B once -> verified final | turn 2: OpenAI',
      )
    stats.restores++
    return !!ok
  } finally {
    await ctx.fiber.dispose()
    state = undefined
  }
}
let passed = 0
for (const c of trials) {
  try {
    passed += Number(await runTest(c))
  } catch {
    console.error('Case failed', c.id, rule || 'unexpected runtime error')
    process.exitCode = 1
    break
  }
}
console.log({ passed, total: trials.length, ...stats })
if (
  passed !== trials.length ||
  stats.network ||
  stats.B !== trials.filter((c) => c.kind === 'switch').length ||
  !stats.B ||
  stats.A !== trials.length ||
  stats.restores !== trials.length
)
  process.exitCode = 1
