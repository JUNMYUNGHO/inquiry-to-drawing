/**
 * Reads every inquiry of a set and records the result.
 *
 *   npm run eval                                          offline demo reader, development set
 *   npm run eval -- --set holdout                         offline demo reader, held-out set
 *   npm run eval -- --reader grok --set dev               shows the expected cost and stops
 *   npm run eval -- --reader grok --set dev --approve-usd 1   checks the estimated spend between cases
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { DEFAULT_MODEL, readWithGrok } from '../agent/loop.js';
import { INSTRUCTIONS } from '../agent/prompt.js';
import { TOOLS } from '../agent/tools.js';
import { readOffline } from '../reader/offline.js';
import { compare } from './compare.js';
import { explain, scoreCase, summarize } from './score.js';
import { loadSet } from './sets.js';

try { process.loadEnvFile(); } catch { /* the offline reader needs no settings */ }

const { values: opt } = parseArgs({ options: {
  reader: { type: 'string', default: 'offline' },
  set: { type: 'string', default: 'dev' },
  only: { type: 'string' },
  model: { type: 'string', default: process.env.GROK_MODEL || DEFAULT_MODEL },
  effort: { type: 'string', default: process.env.GROK_EFFORT || 'low' },
  'approve-usd': { type: 'string' },
} });

/** Dollars per million tokens for grok-4.7, from docs.grok.com/developers/pricing on 2026-12-22. */
const PRICE = { input: 2, output: 6 };

const cases = (await loadSet(opt.set))?.filter((c) => !opt.only || c.id.includes(opt.only));
if (!cases) stop(`There is no evals/${opt.set}/cases.json yet. See evals/${opt.set}/README.md.`);

let read;
let budget = Infinity;
let spent = 0;

if (opt.reader === 'offline') {
  read = async (input) => readOffline(input);
} else if (opt.reader === 'grok') {
  const messages = cases.reduce((n, c) => n + c.turns.length, 0);
  const estimate = estimateUsd(cases);
  console.log(`${cases.length} inquiries with ${messages} messages for ${opt.model}. Expected cost: about $${estimate.toFixed(2)}.`);
  budget = Number(opt['approve-usd']);
  if (!(budget > 0)) stop('Nothing was sent. To go ahead, add --approve-usd with the most this run may cost.');
  if (!process.env.XAI_API_KEY && !process.env.GROK_API_KEY) stop('Add XAI_API_KEY to .env or to the environment first. Keys are made at console.x.ai.');
  const { Grok } = await import('@grok/sdk');
  const client = new Grok({ timeout: 120_000, maxRetries: 3 });
  read = (input) => readWithGrok({ client, model: opt.model, effort: opt.effort, ...input });
} else stop(`Unknown reader: ${opt.reader}. Use offline or grok.`);

const rows = [];
for (const c of cases) {
  const row = { id: c.id, tags: c.tags, about: c.about, turns: [] };
  rows.push(row);
  if (spent >= budget) { row.skipped = true; continue; }
  let state = {};
  const history = [];
  const calls = [];
  let ms = 0;
  try {
    for (const message of c.turns) {
      const out = await read({ message, history, ...state });
      state = { raw: out.raw, open: out.open, handOff: out.handOff };
      calls.push(...out.calls);
      ms += out.ms;
      if (out.usage) spent += out.usage.costUsd ?? (out.usage.input * PRICE.input + out.usage.output * PRICE.output) / 1e6;
      history.push({ role: 'user', content: message }, { role: 'assistant', content: out.reply || 'Recorded.' });
      row.turns.push({ message, reply: out.reply, calls: out.calls });
    }
    Object.assign(row, state, { ms: Math.round(ms * 10) / 10, score: scoreCase(c, { ...state, calls }) });
    console.log(`${row.score.pass ? 'pass' : 'FAIL'}  ${c.id}${row.score.pass ? '' : `  ${explain(row)}`}`);
  } catch (err) {
    row.error = 'Evaluation failed' + (Number.isInteger(err?.status) ? ' (HTTP ' + err.status + ')' : '');
    console.log(`ERROR ${c.id}  ${row.error}`);
  }
}

const summary = summarize(rows);
if (!summary.ran) stop('No inquiry was read, so nothing was saved.');
if (opt.only) stop('A partial run is not saved.', 0);

const report = {
  reader: opt.reader, set: opt.set, date: new Date().toISOString(),
  ...(opt.reader === 'grok' ? { model: opt.model, effort: opt.effort, costUsd: Math.round(spent * 1e4) / 1e4 } : {}),
  summary, rows,
};
// The offline reader always gives the same answer, so its times would only add noise to the file.
if (opt.reader === 'offline') {
  delete report.date;
  delete summary.medianMs;
  delete summary.p90Ms;
  for (const r of rows) delete r.ms;
}
const dir = new URL('results/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL(`${opt.reader}-${opt.set}.json`, dir), JSON.stringify(report, null, 1) + '\n');
await compare();
console.log(`\n${summary.passed} of ${summary.cases} read without a mistake. Saved to evals/results.`);
if (opt.reader === 'grok') console.log(`Cost: about $${spent.toFixed(3)}.`);

function estimateUsd(list) {
  // Rough: English about 4 characters a token, Korean about 1.5, two requests a message.
  const tokens = (t) => [...t].reduce((n, ch) => n + (ch > '\u1100' ? 1 / 1.5 : 1 / 4), 0);
  const fixed = tokens(INSTRUCTIONS) + tokens(JSON.stringify(TOOLS));
  return list.flatMap((c) => c.turns).reduce((usd, m) => usd + (2.3 * (fixed + 500 + tokens(m)) * PRICE.input + 700 * PRICE.output) / 1e6, 0);
}

function stop(message, code = 1) {
  (code ? console.error : console.log)(message);
  process.exit(code);
}
