/**
 * Puts the offline demo reader and the Grok API side by side, on the same inquiries and
 * with the same scoring. Writes evals/results/compare.md and the results part of README.md.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { explain } from './score.js';
import { SETS, loadSet } from './sets.js';

const dir = new URL('results/', import.meta.url);
const NAMES = { dev: 'Development set', holdout: 'Held-out set', blind: 'Independent set' };
const share = (a, b) => (b ? `${a} of ${b} (${Math.round((100 * a) / b)}%)` : 'none');

async function load(reader, set) {
  try {
    return JSON.parse(await readFile(new URL(`${reader}-${set}.json`, dir), 'utf8'));
  } catch {
    return null;
  }
}

const item = (x) => `- **${x.id}** (${x.about}): ${explain(x)}.${x.score && !x.score.unnoticed ? ' The page would ask or an engineer would look at it.' : ''}`;

export async function loadAll() {
  const out = [];
  for (const set of SETS) out.push({ set, cases: (await loadSet(set))?.length ?? 0, offline: await load('offline', set), grok: await load('grok', set) });
  return out;
}

export function render(all) {
  const present = all.filter((s) => s.offline || s.grok);
  const anyGrok = present.some((s) => s.grok);
  const cell = (r, f) => (r ? f(r.summary, r) : 'not run yet');
  const table = (rows) => ['| | Offline demo reader | Grok API |', '|---|---|---|', ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

  const parts = present.map(({ set, offline, grok }) => {
    const both = (label, f) => [label, cell(offline, f), cell(grok, f)];
    const tags = [...new Set([offline, grok].flatMap((r) => Object.keys(r?.summary.tags ?? {})))].sort();
    const md = [`## ${NAMES[set]}`, '', table([
      both('Inquiries read without any mistake', (s) => share(s.passed, s.cases)),
      both('Spec fields recorded correctly', (s) => share(s.fieldsCorrect, s.fields)),
      both('Fields recorded that the customer never stated', (s) => String(s.invented)),
      both('Chose a value instead of asking', (s) => String(s.guessed)),
      both('Wrong hand-off decisions', (s) => String(s.handOffWrong)),
      both('Inquiries with an error the demo did not flag', (s) => String(s.unnoticed)),
      ...(grok ? [
        ['Median time per inquiry', 'under 0.1 s', `${(grok.summary.medianMs / 1000).toFixed(1)} s`],
        ...(Number.isFinite(grok.costUsd) ? [['Cost of the run', '$0', '$' + grok.costUsd.toFixed(3)]] : []),
      ] : []),
    ]), '', 'By topic:', '', table(tags.map((t) => [t, ...[offline, grok].map((r) => cell(r, (s) => (s.tags[t] ? `${s.tags[t].passed} of ${s.tags[t].cases}` : 'none')))]))];

    const failed = (r) => (r?.rows ?? []).filter((x) => !x.score?.pass);
    if (offline && grok) {
      const ok = (r) => new Set(r.rows.filter((x) => x.score?.pass).map((x) => x.id));
      const [a, b] = [ok(offline), ok(grok)];
      const list = (title, rows) => (rows.length ? ['', `${title}:`, '', ...rows.map(item)] : []);
      md.push(...list('Only the offline reader got these wrong', failed(offline).filter((x) => b.has(x.id))));
      md.push(...list('Only Grok got these wrong', failed(grok).filter((x) => a.has(x.id))));
      md.push(...list('Both got these wrong (mistake of Grok shown)', failed(grok).filter((x) => !a.has(x.id))));
    } else {
      const rows = failed(offline ?? grok);
      md.push('', rows.length ? 'Mistakes:' : 'No mistakes.', ...(rows.length ? ['', ...rows.map(item)] : []));
    }
    return md.join('\n');
  });

  const run = present.map((s) => s.grok).find(Boolean);
  const archive = run?.recordsNote ? ' One run on synthetic data. [Check the saved fields and scoring method](../../grok-evaluation.md).' : '';
  const status = anyGrok
    ? `Grok API results were recorded with \`${run.model}\`, reasoning effort \`${run.effort}\`, on ${run.date.slice(0, 10)}.`
    : 'The Grok API has not been called yet. Its column fills in after the first approved run.';
  return `# Offline demo reader and Grok API, side by side\n\nBoth readers get the same inquiries and the same scoring. ${status}${archive}\n\n${parts.join('\n\n')}\n`;
}

/** The short version for the README, between the two markers. */
export function renderShort(all) {
  const present = all.filter((s) => s.offline || s.grok);
  const rows = present.map(({ set, offline, grok }) => `| ${NAMES[set]} | ${offline ? share(offline.summary.passed, offline.summary.cases) : 'not run yet'} | ${grok ? share(grok.summary.passed, grok.summary.cases) : 'not run yet'} |`);
  return ['| Inquiries read without any mistake | Offline demo reader | Grok API |', '|---|---|---|', ...rows].join('\n');
}

const MARK = /(<!-- results:start -->\n)[\s\S]*?(\n<!-- results:end -->)/;

export async function compare() {
  const all = await loadAll();
  await writeFile(new URL('compare.md', dir), render(all));
  const files = (await readdir(dir)).filter((f) => /^(offline|grok)-\w+\.json$/.test(f)).map((f) => f.replace('.json', '')).sort();
  await writeFile(new URL('index.json', dir), JSON.stringify({ files }) + '\n');
  const readme = new URL('../README.md', import.meta.url);
  const text = await readFile(readme, 'utf8').catch(() => '');
  if (MARK.test(text)) await writeFile(readme, text.replace(MARK, (m, a, b) => a + renderShort(all) + b));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await compare();
  console.log('Wrote evals/results/compare.md.');
}
