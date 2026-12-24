import { createSession } from '../engine/session.js';
import { INSTRUCTIONS } from './prompt.js';
import { TOOLS } from './tools.js';

export const DEFAULT_MODEL = 'grok-4.7';
const MAX_TURNS = 6;

/**
 * Read one customer message with Grok. Takes and returns the same things as the offline
 * reader, so the page and the evals treat both alike.
 *
 * @param {object} options
 * @param {{responses: {create: Function}}} options.client  A client from @grok/sdk.
 * @param {string} options.message  What the customer wrote.
 * @param {object} [options.raw]    What the customer said earlier.
 * @param {object} [options.open]   Fields that are still open.
 * @param {{role: 'user'|'assistant', content: string}[]} [options.history]
 */
export async function readWithGrok({ client, message, raw = {}, open = {}, handOff = null, history = [], model = DEFAULT_MODEL, effort = 'low', signal }) {
  const started = performance.now();
  const session = createSession({ raw, open, handOff });
  const usage = { requests: 0, input: 0, cached: 0, output: 0, costUsd: 0 };
  const recorded = Object.keys(session.raw).length ? `\n\nRecorded so far: ${JSON.stringify(session.raw)}` : '';
  const unsettled = Object.keys(session.open).length ? `\nStill open: ${Object.keys(session.open).join(', ')}` : '';

  const input = [
    { role: 'system', content: INSTRUCTIONS + recorded + unsettled },
    ...history.map(({ role, content }) => ({ role: role === 'assistant' ? 'assistant' : 'user', content })),
    { role: 'user', content: message },
  ];

  let reply = '';
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.responses.create({ model, input, tools: TOOLS, reasoning: { effort } }, { signal });
    usage.requests += 1;
    usage.input += response.usage.input_tokens;
    usage.cached += response.usage.input_tokens_details?.cached_tokens ?? 0;
    usage.output += response.usage.output_tokens;
    usage.costUsd = response.usage.cost_usd == null || usage.costUsd == null ? null : usage.costUsd + response.usage.cost_usd;

    const calls = response.output.filter((item) => item.type === 'function_call');
    if (!calls.length) {
      reply = response.toText().trim();
      break;
    }
    // Tool errors go back to the model as data, so it can correct itself on the next turn.
    const outputs = calls.map((call) => ({
      type: 'function_call_output',
      call_id: call.call_id,
      output: JSON.stringify(session.run(call.name, call.arguments)),
    }));
    input.push(...response.toInput(), ...outputs);
  }

  return {
    reader: 'grok',
    reply,
    raw: session.raw,
    open: session.open,
    result: session.result,
    handOff: session.handOff,
    calls: session.calls,
    usage,
    model,
    effort,
    ms: Math.round(performance.now() - started),
  };
}
