import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadAll, render, renderShort } from '../evals/compare.js';
import { explain, scoreCase } from '../evals/score.js';
import { SETS, checkCases, loadSet } from '../evals/sets.js';
import { readOffline } from '../reader/offline.js';
import { EXAMPLES } from '../app/examples.js';

test('the shared demo case asks which volume to use', () => {
  const item = EXAMPLES.find(x => x.title === 'Size and volume disagree');
  const response = readOffline({message: item.turns[0].text});
  assert.match(response.reply, /210 L/);
  assert.match(response.reply, /300 L/);
  assert.match(response.reply, /어느 쪽/);
});
import { converse, size } from './helpers.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('the held-out set is unchanged since it was locked and shares no message with the development set', async () => {
  const [dev, holdout] = [await loadSet('dev'), await loadSet('holdout')]; // loadSet checks the lock
  assert.equal(holdout.length, JSON.parse(await read('evals/holdout/lock.json')).cases);
  const known = new Set(dev.flatMap((c) => c.turns));
  assert.deepEqual(holdout.flatMap((c) => c.turns).filter((t) => known.has(t)), []);
});

test('recorded offline results are what the reader answers today', async () => {
  for (const set of SETS) {
    const cases = await loadSet(set);
    const recorded = await read(`evals/results/offline-${set}.json`).then(JSON.parse, () => null);
    if (!cases || !recorded) continue;
    assert.equal(recorded.rows.length, cases.length);
    for (const [i, c] of cases.entries()) {
      const out = converse(readOffline, ...c.turns);
      const row = recorded.rows[i];
      assert.deepEqual([row.id, row.raw, row.open, row.handOff, row.turns.at(-1).reply], [c.id, out.raw, JSON.parse(JSON.stringify(out.open)), out.handOff, out.reply], c.id);
      assert.equal(row.score.pass, scoreCase(c, out).pass, c.id);
    }
  }
});

test('the tables in the README and in compare.md show the recorded results', async () => {
  const all = await loadAll();
  assert.equal(await read('evals/results/compare.md'), render(all));
  const readme = await read('README.md');
  assert.ok(readme.includes(renderShort(all)), 'run "npm run compare"');
  for (const { offline } of all) {
    for (const row of (offline?.rows ?? []).filter((r) => !r.score.pass)) assert.ok(readme.includes(row.id), `the README hides the failure ${row.id}`);
  }
});

test('each kind of mistake is counted, and it is clear which ones nobody would notice', () => {
  const c = { expect: { ...size(600, 500, 700), max_temp_c: 100 }, open: ['hinge_side'] };
  const good = { raw: { ...c.expect }, open: { hinge_side: { reason: 'undecided' } }, handOff: null, calls: [] };
  const score = (changes) => scoreCase(c, { ...good, ...changes });
  assert.deepEqual([score({}).pass, score({}).unnoticed], [true, false]);

  const swapped = score({ raw: { ...good.raw, ...size(500, 600, 700) } });
  assert.deepEqual([swapped.pass, swapped.wrong.length, swapped.unnoticed], [false, 2, true]);

  const lost = score({ raw: size(600, 500, 700) });
  assert.deepEqual([lost.pass, lost.unnoticed], [false, false], 'the page asks for a missing temperature');

  const guessed = score({ raw: { ...good.raw, hinge_side: 'left' }, open: {} });
  assert.deepEqual([guessed.guessed, guessed.unnoticed], [['hinge_side'], true]);
  assert.match(explain({ score: guessed, raw: { hinge_side: 'left' } }), /chose `left` for `hinge_side` instead of asking/);

  const forgotten = score({ open: {} });
  assert.deepEqual([forgotten.pass, forgotten.unnoticed], [false, false], 'a hinge side nobody mentioned is asked for anyway');

  const alarm = score({ handOff: { reason: 'other_product' } });
  assert.deepEqual([alarm.pass, alarm.unnoticed], [false, false]);
  const missedHazard = scoreCase({ expect: {}, handOff: 'flammable_or_explosive' }, { raw: {}, open: {}, handOff: null, calls: [] });
  assert.deepEqual([missedHazard.pass, missedHazard.unnoticed], [false, true]);
});

test('a list of cases from someone else is checked before it is used', () => {
  const ok = { id: 'x1', tags: [], about: 'Test', turns: ['600x500x700'], expect: size(600, 500, 700), open: ['hinge_side'] };
  assert.deepEqual(checkCases([ok]), []);
  const problems = checkCases([ok, { ...ok, expect: { colour: 'red', door: 'sliding' }, open: ['lid'], handOff: 'boring', turns: [] }]).join('\n');
  for (const part of ['already has', 'colour', 'sliding', 'lid', 'boring', 'at least one message']) assert.ok(problems.includes(part), part);
  assert.equal(checkCases({}).length, 1);
});

test('a paid run needs an approved amount and a key, in that order', () => {
  const env = { ...process.env };
  for (const k of ['XAI_API_KEY', 'GROK_API_KEY']) env[k] = '';
  const run = (...args) => spawnSync(process.execPath, ['evals/run.js', '--reader', 'grok', '--set', 'dev', ...args], { cwd: fileURLToPath(root), env, encoding: 'utf8' });
  const plain = run();
  assert.equal(plain.status, 1);
  assert.match(plain.stdout, /Expected cost: about \$/);
  assert.match(plain.stderr, /Nothing was sent/);
  const noKey = run('--approve-usd', '1');
  assert.equal(noKey.status, 1);
  assert.match(noKey.stderr, /Add XAI_API_KEY/);
});

test('a discretionary hand-off does not count as an unflagged mistake', () => {
  const response = {raw:{}, open:{}, handOff:null, calls:[]};
  const score = scoreCase({expect:{}, handOff:'any'}, response);
  assert.equal(score.pass, true);
  assert.equal(score.unnoticed, false);
  const required = scoreCase({expect:{}, handOff:'review'}, response);
  assert.equal(required.pass, false);
  assert.equal(required.unnoticed, true);
});
