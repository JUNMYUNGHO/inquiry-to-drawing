import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSession } from '../engine/index.js';
import { size } from './helpers.js';

test('a field is either recorded or open, never both', () => {
  const s = createSession({ raw: { ...size(600, 500, 700), hinge_side: 'left' } });
  s.run('leave_open', { field: 'hinge_side', reason: 'undecided', quotes: ['아직 미정'] });
  assert.equal(s.raw.hinge_side, undefined);
  assert.equal(s.open.hinge_side.reason, 'undecided');
  s.run('set_spec', { hinge_side: 'right' });
  assert.equal(s.raw.hinge_side, 'right');
  assert.equal(s.open.hinge_side, undefined);
});

test('naming the handle settles an unclear hinge, a volume settles an open size', () => {
  const s = createSession({ raw: size(600, 500, 700), open: { hinge_side: { reason: 'unclear_words' } } });
  s.run('set_spec', { handle_side: 'right' });
  assert.deepEqual(s.open, {});
  assert.equal(s.result.spec.hinge_side, 'left');
  s.run('leave_open', { field: 'inner_height_mm', reason: 'two_values', quotes: [], candidates: [700, 900] });
  s.run('set_spec', { capacity_l: 300 });
  assert.deepEqual(s.open, {});
});

test('the answer to a question is taken over', () => {
  const s = createSession({ raw: { ...size(600, 500, 700), capacity_l: 300, max_temp_c: 100, hinge_side: 'left' } });
  const [keepSize, keepVolume] = s.result.questions[0].answers;
  assert.equal(createSession({ raw: s.raw }).answer(keepSize).ready, true);
  const r = createSession({ raw: s.raw }).answer(keepVolume);
  assert.equal(r.ready, true);
  assert.ok(Math.abs(r.derived.volumeL - 300) < 15);
});

test('bad calls come back as errors and change nothing', () => {
  const s = createSession({ raw: size(600, 500, 700) });
  for (const [name, args] of [['delete_all', {}], ['set_spec', '{oops'], ['leave_open', { field: 'colour', reason: 'undecided' }], ['leave_open', { field: 'door', reason: 'because' }], ['hand_off', { reason: 'boring' }]]) {
    assert.ok(s.run(name, args).error, name);
  }
  assert.deepEqual(s.raw, size(600, 500, 700));
  assert.equal(s.calls.filter((c) => c.error).length, 5);
});

test('a reader is told what to ask next', () => {
  const out = createSession().run('set_spec', { ...size(600, 500, 700), max_temp_c: 100 });
  assert.match(out.ask_next.en, /On which side is the hinge/);
  assert.match(out.ask_next.ko, /경첩/);
});
