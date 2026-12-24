import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreCase, explain } from '../evals/score.js';
import { loadSet } from '../evals/sets.js';
import { readOffline } from '../reader/offline.js';
import { normalize } from '../reader/text.js';
import { converse, size } from './helpers.js';

test('the development set is read without a mistake', async () => {
  for (const c of await loadSet('dev')) {
    const out = converse(readOffline, ...c.turns);
    const score = scoreCase(c, out);
    assert.ok(score.pass, `${c.id}: ${explain({ score, raw: out.raw })}`);
  }
});

const reads = (messages, raw, open = []) => test(`reads: ${messages.join(' | ')}`, () => {
  const out = converse(readOffline, ...messages);
  assert.deepEqual(out.raw, raw);
  assert.deepEqual(Object.keys(out.open).sort(), open.slice().sort());
});

// Notations from the shop floor
reads(['W600 D500 H700, 사용온도 MAX 200도, 선반 4단, 캐스터 부착, 경첩 좌측'], { ...size(600, 500, 700), max_temp_c: 200, shelves: 4, casters: true, hinge_side: 'left' });
reads(['내부사이즈 W600×D500×H700, 180도'], { ...size(600, 500, 700), max_temp_c: 180 });
reads(['H700 x W600 x D500 mm, 120 C'], { ...size(600, 500, 700), max_temp_c: 120 });
reads(['600(W)x500(D)x700(H) 150도'], { ...size(600, 500, 700), max_temp_c: 150 });
reads(['가로 세로 높이 600 500 700, 온도는 150까지'], { ...size(600, 500, 700), max_temp_c: 150 });
reads(['내부 용적 0.2㎥, 60~120도 사용'], { capacity_l: 200, max_temp_c: 120 });
reads(['1,200 x 900 x 1,400mm, 250도, 3상 380V'], { ...size(1200, 900, 1400), max_temp_c: 250, site_power: '380v_3ph' });
// Ranges and alternatives stay open
reads(['150~200리터, 80도'], { max_temp_c: 80 }, ['capacity_l']);
reads(['높이 600~650, 폭 500, 깊이 500, 80도'], { inner_width_mm: 500, inner_depth_mm: 500, max_temp_c: 80 }, ['inner_height_mm']);
// Hinge and handle
reads(['도어는 우측 힌지(좌측 손잡이), 내부 600x500x700 150도'], { ...size(600, 500, 700), max_temp_c: 150, hinge_side: 'right', handle_side: 'left' });
reads(['손잡이 오른쪽 경첩 왼쪽, 내부 600x500x700 150도'], { ...size(600, 500, 700), max_temp_c: 150, hinge_side: 'left', handle_side: 'right' });
reads(['경첩 방향은 상관없습니다. 내부 600x500x700 150도'], { ...size(600, 500, 700), max_temp_c: 150 }, ['hinge_side']);
reads(['내부 600x500x700 150도 경첩 왼쪽', '경첩을 왼쪽에서 오른쪽으로 바꿔주세요'], { ...size(600, 500, 700), max_temp_c: 150, hinge_side: 'right' });
// Corrections
reads(['내부 600x500x700 150도 경첩 왼쪽', '폭을 100 줄이고 높이를 200 늘려주세요'], { ...size(500, 500, 900), max_temp_c: 150, hinge_side: 'left' });
reads(['Inside 600x500x700 mm, 150 C', 'Increase the height by 200 mm and change 500 to 550'], { ...size(600, 550, 900), max_temp_c: 150 });
reads(['Inside 600x500x700 mm, 150 C', "It's 900 instead of 700"], { ...size(600, 500, 900), max_temp_c: 150 });
reads(['온도 200도, 아니 180도로 해주세요. 내부 600x500x700'], { ...size(600, 500, 700), max_temp_c: 180 });
// Numbers that are not part of the spec
reads(['모델 AB-150F 같은 거요. 연락처 010-1234-5678, 2027-01-15까지. 내부 600x500x700, 150도'], { ...size(600, 500, 700), max_temp_c: 150 });
reads(['관찰창 유무는 상관없습니다. 내부 600x500x700 150도'], { ...size(600, 500, 700), max_temp_c: 150 });

test('written numbers become digits, particles stay', () => {
  assert.equal(normalize('육백에 오백오십에 천이백'), '600에 550에 1200');
  assert.equal(normalize('이백오십도, 네 개'), '250도, 4개');
  assert.equal(normalize('오백이 넘으면'), '500이 넘으면');
  assert.equal(normalize('일반 사용, 네 대략 그렇습니다'), '일반 사용, 네 대략 그렇습니다');
});

test('the reply is in the language of the message and ends with one question', () => {
  const ko = readOffline({ message: '내부 600x500x700, 150도' });
  assert.match(ko.reply, /경첩은 왼쪽과 오른쪽 중/);
  assert.match(ko.english, /On which side is the hinge/);
  const en = readOffline({ message: 'Inside 600 x 500 x 700 mm, 150 °C' });
  assert.match(en.reply, /^Recorded: inside 600 × 500 × 700 mm/);
  assert.equal(en.english, null);
});

test('a number it cannot place is reported', () => {
  const out = readOffline({ message: '내부 600x500x700, 150도, 그리고 45도 부탁해요 77' });
  assert.match(out.reply, /77/);
  assert.equal(Object.values(out.raw).includes(77), false);
});

test('random text never crashes it and never makes it choose a hinge side', () => {
  const words = ['내부', '외형', '폭', '깊이', '높이', '600', '0.7', 'x', '/', ' ', 'mm', 'cm', 'm', '도', '°F', '리터', '경첩', '손잡이', '왼쪽', '오른쪽', '말고', '아니', '더 높여', '줄여', '~', '-', '(W x H x D)', 'W', ',', '.', '창', '없이', '선반', '단', '대', 'inside', 'wide', 'not', 'from', 'to', 'by', '육백', '미정', '316L', '"', '영하', '에서', '으로', '문 폭'];
  let seed = 11;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let i = 0; i < 1500; i++) {
    const message = Array.from({ length: 1 + random(30) }, () => words[random(words.length)] + (random(2) ? ' ' : '')).join('');
    const out = readOffline({ message });
    assert.equal(out.calls.some((c) => c.error), false, message);
    assert.doesNotMatch(out.reply, /undefined|NaN|\[object/, message);
    if (!message.includes('경첩')) assert.equal(out.raw.hinge_side, undefined, message);
    if (!message.includes('손잡이')) assert.equal(out.raw.handle_side, undefined, message);
    if (out.result.spec.door === 'single' && !out.raw.hinge_side && !out.raw.handle_side) assert.equal(out.result.spec.hinge_side, null, message);
  }
});

test('long input is read quickly', () => {
  for (const m of ['x'.repeat(2000), '600 '.repeat(500), '가로 x '.repeat(280), '6'.repeat(2000), '600x'.repeat(490), 'a-'.repeat(1000)]) {
    const t = performance.now();
    readOffline({ message: m });
    assert.ok(performance.now() - t < 400, m.slice(0, 10));
  }
});
