import { Grok } from '@grok/sdk';

/**
 * A real SDK client whose network layer is replaced by scripted answers, so the tests
 * check the requests we would send without a key and without calling Grok.
 */
export function scriptedGrok(script) {
  const requests = [];
  const client = new Grok({
    apiKey: 'test-key',
    maxRetries: 0,
    fetch: async (request) => {
      requests.push(await request.clone().json());
      const step = script[Math.min(requests.length, script.length) - 1];
      if (step instanceof Response) return step.clone();
      const response = {
        id: `resp_${requests.length}`, object: 'response', status: 'completed', model: 'grok-4.7', created_at: 0,
        output: step.map((item, i) => (typeof item === 'string'
          ? { type: 'message', id: `msg_${i}`, role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: item, annotations: [] }] }
          : { type: 'function_call', id: `fc_${i}`, call_id: `call_${requests.length}_${i}`, name: item.name, arguments: typeof item.args === 'string' ? item.args : JSON.stringify(item.args), status: 'completed' })),
        usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120, input_tokens_details: { cached_tokens: 40 }, output_tokens_details: { reasoning_tokens: 5 } },
      };
      const event = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
      return new Response(event('response.created', { response: { ...response, status: 'in_progress', output: [] } }) + event('response.completed', { response }), {
        headers: { 'content-type': 'text/event-stream' },
      });
    },
  });
  return { client, requests };
}

