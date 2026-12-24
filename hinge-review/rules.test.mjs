import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { cases } from './grok.mjs';

const page = readFileSync(new URL('index.html', import.meta.url), 'utf8');
const source = page.split('<script id="engine">')[1].split('</script>')[0];
const { extract, assess, samples } = runInNewContext(source + '\n({ extract, assess, samples })');
const copy = obj => JSON.parse(JSON.stringify(obj));
for (const [index, {id, rfq, expected}] of cases.entries()) {
  test('Browser and optional API evaluation use the same inquiry — '+id, () => {
    assert.equal(samples[index], rfq);
    const fields = extract(rfq);
    assert.deepEqual(copy(fields), expected);
    const result = assess(fields, null);
    assert.equal(result.kind, ['draft', 'review', 'ask', 'ask', 'draft', 'draft', 'ask', 'ask', 'ask', 'ask'][index]);
    assert.equal(result.canIssueQuote, false);
    assert.equal(result.canReleaseToProduction, false);
  });
}
test('preview never resolves an unanswered question', () => {
  const data = extract(samples[2]);
  const sim = assess(data, 'right');
  assert.equal(data.hinge, null);
  assert.equal(sim.kind, 'ask');
  assert.equal(sim.parts.handle, 'left');
  assert.equal(assess(data, null).parts.handle, null);
});
test('left and right mirror the handle without rewriting input', () => {
  const data = extract(samples[0]);
  assert.equal(assess(data, null).parts.handle, 'right');
  assert.equal(assess(data, 'right').parts.handle, 'left');
  assert.equal(data.hinge, 'left');
});
test('hold when exceeding either illustrative threshold', () => {
  const decide = s => assess(extract(s), null);
  assert.equal(decide('250 L 180°C left hinge').kind, 'draft');
  assert.equal(decide('251 L 180°C left hinge').kind, 'review');
  assert.equal(decide('250 L 181°C left hinge').kind, 'review');
  assert.equal(decide('251 L 181°C').holds.length, 2);
  assert.deepEqual(copy(decide('251 L 181°C').missing), ['hinge']);
});
test('leave conflicting volumes, optional sides and unknown inputs unresolved', () => {
  assert.equal(extract('150 L 또는 180리터').capacityL, null);
  assert.equal(extract('150℃ 또는 160도').temperatureC, null);
  assert.equal(extract('손잡이는 왼쪽입니다.').hinge, null);
  assert.equal(extract('left or right hinge').hinge, null);
  assert.equal(extract('경첩은 좌측 말고 추후 결정').hinge, null);
  assert.equal(assess(extract(''), null).missing.length, 3);
});

// Separate regression checks. These are not part of the ten development fixtures.
test('a question about feasibility is not a hinge choice', () => {
  for (const q of ['경첩은 왼쪽으로 가능한가요?', '경첩은 왼쪽으로 가능한지 궁금합니다.',
    '우측 힌지로 될까요?', 'Is a left hinge possible?']) {
    const parsed = extract('180 L 150°C ' + q);
    assert.equal(parsed.hinge, null, q);
    assert.equal(assess(parsed, 'right').kind, 'ask');
  }
});
test('do not invert a rejected choice or turn a wall into a hinge', () => {
  for (const q of ['경첩은 왼쪽으로 설치하지 마세요.', '오른쪽 경첩은 원하지 않습니다.',
    '왼쪽은 벽이라 경첩 방향을 추천해 주세요.', '왼쪽은 벽입니다. 경첩은 어디에 달리나요?',
    'Please avoid a right hinge.']) {
    assert.equal(extract('180 L 150°C ' + q).hinge, null, q);
  }
});
test('thousands separators preserve the review threshold', () => {
  const fields = extract('1,180L 150°C 왼쪽 경첩');
  assert.equal(fields.capacityL, 1180);
  assert.equal(fields.hinge, 'left');
  assert.equal(assess(fields, null).kind, 'review');
  assert.equal(extract('1,250,000리터').capacityL, 1250000);
  assert.equal(extract('1,180℃').temperatureC, 1180);
  for (const text of ['1,18L', '1, 180L', '1 180L', '1,,180L'])
    assert.equal(extract(text).capacityL, null, text);
});
