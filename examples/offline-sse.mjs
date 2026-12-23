// Offline protocol fixtures only. Neither keys nor network access are needed.
export function simulate(stage, model, a, b, signal) {
  let frames
  if (stage === 'first' || stage === 'next') {
    const items =
      stage === 'first'
        ? [
            {
              type: 'reasoning',
              id: 'rs_lab',
              encrypted_content: 'offline-private-replay',
              summary: [{ type: 'summary_text', text: 'offline-private-content' }],
            },
            {
              type: 'function_call',
              id: 'fc_lab',
              call_id: 'call_lab_a',
              name: 'read_test_receipt',
              arguments: '{}',
            },
          ]
        : [
            {
              type: 'message',
              id: 'msg_lab',
              role: 'assistant',
              content: [{ type: 'output_text', text: 'NEXT_OK', annotations: [] }],
            },
          ]
    frames = [
      { type: 'response.created', response: { id: 'resp_lab', model } },
      ...items.flatMap((item, output_index) => [
        { type: 'response.output_item.added', output_index, item },
        { type: 'response.output_item.done', output_index, item },
      ]),
      {
        type: 'response.completed',
        response: {
          id: 'resp_lab',
          model,
          status: 'completed',
          output: items,
          usage: { input_tokens: 6, output_tokens: 3, total_tokens: 9 },
        },
      },
    ]
  } else {
    const content = [
      { type: 'thinking', thinking: 'offline-native', signature: 'fixture-native' },
      stage === 'handoff'
        ? {
            type: 'tool_use',
            id: 'tool_lab_b',
            name: 'verify_test_receipt',
            input: { receipt: a },
          }
        : {
            type: 'text',
            text: b,
          },
    ]
    frames = [
      {
        type: 'message_start',
        message: {
          id: 'msg_lab',
          type: 'message',
          role: 'assistant',
          model,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 7, output_tokens: 1 },
        },
      },
      ...content.flatMap((content_block, index) => [
        { type: 'content_block_start', index, content_block },
        { type: 'content_block_stop', index },
      ]),
      {
        type: 'message_delta',
        delta: { stop_reason: stage === 'handoff' ? 'tool_use' : 'end_turn', stop_sequence: null },
        usage: { output_tokens: 5 },
      },
      { type: 'message_stop' },
    ]
  }
  const sse = frames.map((o) => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n').join('')
  // The Messages adapter finishes at message_stop and may close the request before HTTP EOF.
  const streaming = stage === 'handoff' || stage === 'finish'
  const body = streaming
    ? new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse))
          const timer = setTimeout(() => controller.close(), 1200)
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              controller.error(signal.reason)
            },
            { once: true },
          )
        },
      })
    : sse
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}
