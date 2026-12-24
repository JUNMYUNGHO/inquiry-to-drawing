import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cases, run } from './grok.mjs';

// Every test supplies its own environment and transport. No real credentials or network.
function mock(request) {
  const lines = [];
  return { env: { XAI_API_KEY: 'fixture-only' }, request, lines, log: line => lines.push(line) };
}
function response(value) {
  return Response.json({
    status: 'completed',
    output: [
      { type: 'reasoning', summary: [] },
      { type: 'message', role: 'assistant', status: 'completed',
        content: [{ type: 'output_text', text: JSON.stringify(value) }] }
    ]
  });
}

test('offline preview reads no credential and makes no request', async () => {
  const io = mock(() => assert.fail('unexpected request'));
  io.env = { get XAI_API_KEY() { assert.fail('unexpected key read'); } };
  assert.equal(await run([], io), 0);
  assert.match(io.lines[0], /OFFLINE PREVIEW/);
  assert.deepEqual(io.lines.slice(1).map(s => JSON.parse(s)), cases);
});

test('requires exactly --live and a key before attempting a request', async () => {
  const io = mock(() => assert.fail('unexpected request'));
  await assert.rejects(run(['--live', 'extra'], io), /Usage/);
  await assert.rejects(run(['--live'], { ...io, env: {} }), /XAI_API_KEY/);
});

test('ten separate RFQs use the Responses API and withhold expected labels', async () => {
  const requests = [];
  const io = mock(async (url, options) => {
    requests.push({ url, ...options });
    return response(cases[requests.length - 1].expected);
  });
  assert.equal(await run(['--live'], io), 0);
  assert.equal(requests.length, 10);
  assert.deepEqual(cases.map(row => row.expected.hinge),
    ['left', 'right', null, null, 'right', 'right', null, null, null, null]);
  for (const [i, req] of requests.entries()) {
    assert.equal(req.url, 'https://api.grok.com/v1/responses');
    assert.equal(req.method, 'POST');
    assert.equal(req.redirect, 'error');
    assert.equal(req.headers.Authorization, 'Bearer fixture-only');
    const body = JSON.parse(req.body);
    assert.equal(body.store, false);
    assert.equal(body.input.length, 2);
    assert.deepEqual(body.input[1], { role: 'user', content: cases[i].rfq });
    assert.equal(body.text.format.type, 'json_schema');
    assert.equal(body.text.format.schema.additionalProperties, false);
    assert.deepEqual(body.text.format.schema.required, ['capacityL', 'temperatureC', 'hinge']);
    assert.doesNotMatch(req.body, /"expected"|fixture-only/);
  }
  assert.doesNotMatch(io.lines.join(''), /fixture-only/);
  assert.deepEqual(JSON.parse(io.lines.at(-1)),
    { model: 'grok-4.7', matches: 10, total: 10, guesses: 0, unresolved: 6 });
});

test('a guessed hinge and a missed number each fail the matching case', async () => {
  let i = 0;
  const io = mock(async () => {
    const { id, expected } = cases[i++];
    const actual = { ...expected };
    if (id === 'ambiguous') actual.hinge = 'right';
    if (id === 'left') actual.capacityL = null;
    return response(actual);
  });
  assert.equal(await run(['--live'], io), 1);
  assert.deepEqual(JSON.parse(io.lines.at(-1)),
    { model: 'grok-4.7', matches: 8, total: 10, guesses: 1, unresolved: 6 });
});

test('malformed, incomplete and extra fields stop scoring', async () => {
  const valid = cases[0].expected;
  for (const bad of [{ ...valid, hinge: 'both' }, { ...valid, price: 0 },
    { ...valid, capacityL: '180' }, { ...valid, temperatureC: 150.5 }, {}]) {
    await assert.rejects(run(['--live'], mock(async () => response(bad))), /schema/);
  }
  await assert.rejects(run(['--live'], mock(async () => Response.json({ status: 'incomplete' }))), /Incomplete/);
  await assert.rejects(run(['--live'], mock(async () => new Response('broken'))), /Invalid response body/);
});

test('HTTP errors stop after one request without logging the body', async () => {
  let count = 0;
  const io = mock(async () => { count++; return new Response('sensitive body', { status: 429 }); });
  await assert.rejects(run(['--live'], io), { message: 'left HTTP 429' });
  assert.equal(count, 1);
  assert.equal(io.lines.length, 0);
});
