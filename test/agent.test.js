import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleChat, handleStatus } from '../agent/http.js';
import { readWithGrok } from '../agent/loop.js';
import { TOOLS } from '../agent/tools.js';
import { FIELDS } from '../engine/index.js';
import { size } from './helpers.js';
import { scriptedGrok } from './sdk-helper.js';

const post = (body) => new Request('http://localhost/api/chat', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const withEnv = async (values, run) => {
  const names = ['XAI_API_KEY', 'GROK_API_KEY', 'ALLOW_PAID_CALLS'];
  const saved = names.map((n) => process.env[n]);
  for (const n of names) { if (values[n]) process.env[n] = values[n]; else delete process.env[n]; }
  try { return await run(); } finally { names.forEach((n, i) => { if (saved[i] === undefined) delete process.env[n]; else process.env[n] = saved[i]; }); }
};

test('tool calls fill the spec and the checked result goes back', async () => {
  const { client, requests } = scriptedGrok([[{ name: 'set_spec', args: { ...size(600, 500, 700), max_temp_c: 300, window: true } }], ['done']]);
  const out = await readWithGrok({ client, message: '내부 600x500x700, 300도, 창 있는 걸로' });
  assert.equal(out.result.spec.window, false);
  assert.equal(out.raw.window, true, 'what the customer said is kept as said');
  assert.deepEqual([out.reader, out.reply, out.usage.requests, out.usage.input, out.usage.cached], ['grok', 'done', 2, 200, 80]);
  assert.equal(requests[0].model, 'grok-4.7');
  assert.deepEqual(requests[0].tools.map((t) => t.name), ['set_spec', 'leave_open', 'hand_off']);
  const returned = JSON.parse(requests[1].input.find((i) => i.type === 'function_call_output').output);
  assert.match(returned.changed_by_a_rule[0], /no window/);
  assert.match(returned.ask_next.ko, /경첩/);
});

test('an unclear hinge side can be left open', async () => {
  const { client } = scriptedGrok([[{ name: 'set_spec', args: size(600, 500, 700) }, { name: 'leave_open', args: { field: 'hinge_side', reason: 'unclear_words', quotes: ['왼쪽으로 열리게'] } }], ['ok']]);
  const out = await readWithGrok({ client, message: '왼쪽으로 열리게' });
  assert.equal(out.result.spec.hinge_side, null);
  assert.match(out.result.questions[0].en, /왼쪽으로 열리게/);
});

test('an oversized request reaches the rules unchanged', async () => {
  const { client } = scriptedGrok([[{ name: 'set_spec', args: { inner_width_mm: 2000 } }], ['ok']]);
  const out = await readWithGrok({ client, message: '폭 2미터' });
  assert.equal(out.raw.inner_width_mm, 2000);
  assert.match(out.result.blockers[0].en, /2000 mm is outside/);
  const props = TOOLS[0].parameters.properties;
  assert.deepEqual(Object.keys(props), FIELDS.map((f) => f.key));
  for (const p of Object.values(props)) assert.ok(!('maximum' in p) && !('minimum' in p));
});

test('bad calls are returned as errors and a model that never stops is stopped', async () => {
  const bad = scriptedGrok([[{ name: 'delete_everything', args: {} }, { name: 'set_spec', args: '{not json' }], ['ok']]);
  const out = await readWithGrok({ client: bad.client, message: 'x' });
  assert.equal(out.calls.filter((c) => c.error).length, 2);
  assert.match(JSON.parse(bad.requests[1].input.at(-2).output).error, /Unknown tool/);
  const endless = scriptedGrok([[{ name: 'set_spec', args: { shelves: 2 } }]]);
  assert.equal((await readWithGrok({ client: endless.client, message: 'x' })).reply, '');
  assert.equal(endless.requests.length, 6);
});

test('what is known and what is open is sent along', async () => {
  const { client, requests } = scriptedGrok([['ok']]);
  await readWithGrok({ client, message: '높이 900', raw: { inner_height_mm: 700 }, open: { hinge_side: { reason: 'undecided' } }, history: [{ role: 'user', content: '700' }, { role: 'assistant', content: 'ok' }] });
  assert.match(requests[0].input[0].content, /Recorded so far: {"inner_height_mm":700}\nStill open: hinge_side/);
  assert.deepEqual(requests[0].input.slice(1).map((m) => m.role), ['user', 'assistant', 'user']);
});

test('a key alone does not switch paid calls on', async () => {
  const status = async () => (await handleStatus().json());
  await withEnv({}, async () => {
    assert.deepEqual([(await status()).grok, (await status()).reason], [false, 'no_key']);
    assert.equal((await handleChat(post({ message: 'hi' }))).status, 503);
  });
  await withEnv({ XAI_API_KEY: 'k' }, async () => {
    assert.deepEqual([(await status()).grok, (await status()).reason], [false, 'not_allowed']);
    assert.equal((await handleChat(post({ message: 'hi' }))).status, 503);
  });
  await withEnv({ XAI_API_KEY: 'k', ALLOW_PAID_CALLS: 'yes' }, async () => assert.equal((await status()).grok, true));
});

test('the HTTP handler checks its input', async () => {
  const { client } = scriptedGrok([['ok']]);
  const call = (body, ip) => handleChat(post(body), { client, ip });
  assert.equal((await call('{oops', 'a')).status, 400);
  assert.equal((await call({ message: '  ' }, 'a')).status, 400);
  assert.equal((await call({ message: 'x'.repeat(2001) }, 'a')).status, 413);
  const ok = await call({ message: 'hello', raw: 'nonsense', open: [1] }, 'a');
  assert.equal(ok.status, 200);
  assert.equal('result' in (await ok.json()), false, 'the page works the result out itself');
  let last;
  for (let i = 0; i < 21; i++) last = await call({ message: 'hello' }, 'b');
  assert.equal(last.status, 429);
});

test('a refused key gives a message that says what to do', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { client } = scriptedGrok([new Response('{"error":"bad key sk-secret"}', { status: 401, headers: { 'content-type': 'application/json' } })]);
  const res = await handleChat(post({ message: 'hello' }), { client, ip: 'c' });
  const { error } = await res.json();
  assert.equal(res.status, 502);
  assert.match(error, /Check XAI_API_KEY/);
  assert.ok(!error.includes('sk-secret'));
});
