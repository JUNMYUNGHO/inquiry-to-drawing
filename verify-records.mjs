// Re-score the two archived sets. This file has no SDK import or network calls.
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { loadSet } from './evals/sets.js';
import { scoreCase, summarize } from './evals/score.js';
import { INSTRUCTIONS } from './agent/prompt.js';
import { TOOLS } from './agent/tools.js';
import { cleanRaw } from './engine/fields.js';

const stamp = createHash('sha256').update(INSTRUCTIONS + JSON.stringify(TOOLS)).digest('hex');
for (const set of ['dev', 'holdout']) {
  const cases = await loadSet(set);
  const path = new URL('./evals/results/grok-' + set + '.json', import.meta.url);
  const report = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(report.set, set);
  assert.equal(report.reader, 'grok');
  assert.equal(report.promptAndToolsSha256, stamp, 'Prompt or tool schema changed');
  assert.equal(report.rows.length, cases.length);
  const rows = cases.map((c, i) => {
    const row = report.rows[i];
    assert.equal(row.id, c.id);
    assert.deepEqual(row.tags, c.tags);
    assert.deepEqual(row.turns.map(t => t.message), c.turns);
    assert.deepEqual(cleanRaw(row.raw), row.raw);
    const score = scoreCase(c, { ...row, calls: [] });
    // Tool transcripts were discarded. Preserve the counter captured by the runner.
    score.toolErrors = row.score.toolErrors;
    assert.deepEqual(score, row.score, c.id);
    return { ...row, score };
  });
  const summary = summarize(rows);
  assert.deepEqual(summary, report.summary);
  console.log(set, summary.passed + '/' + summary.cases, 'exact,', summary.guessed, 'guessed,', summary.unnoticed, 'unflagged');
}
