import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanRaw, draftQuote, mergeRaw, resolveSpec, workOrder } from '../engine/index.js';
import { size } from './helpers.js';

const full = { ...size(600, 500, 700), max_temp_c: 200, hinge_side: 'left' };
const about = (list, field) => list.filter((x) => x.field === field).length;
const asks = (r) => r.questions.map((q) => q.id);

test('a complete request is ready and keeps its numbers', () => {
  const r = resolveSpec({ ...full, shelves: 3 });
  assert.equal(r.ready, true);
  assert.equal(r.spec.temp_class_c, 200);
  assert.deepEqual(r.derived.outer, { w: 760, d: 740, h: 1080 });
  assert.deepEqual([r.questions, r.corrections, r.blockers], [[], [], []]);
});

test('missing items are asked for, one question each', () => {
  assert.deepEqual(asks(resolveSpec({})), ['size', 'max_temp_c']);
  assert.deepEqual(asks(resolveSpec(size(600, 500, 700))), ['max_temp_c', 'hinge_side']);
  const partly = resolveSpec({ inner_width_mm: 600, max_temp_c: 100, hinge_side: 'left' });
  assert.deepEqual(partly.questions[0].fields, ['inner_depth_mm', 'inner_height_mm']);
  assert.match(partly.questions[0].ko, /깊이와 높이는/);
  assert.equal(resolveSpec({ capacity_l: 150, max_temp_c: 100, hinge_side: 'left' }).ready, true, 'a volume is enough');
});

test('the hinge side is never chosen', () => {
  const r = resolveSpec({ ...size(600, 500, 700), max_temp_c: 150 });
  assert.equal(r.spec.hinge_side, null);
  assert.equal(r.spec.handle_side, null);
  assert.equal(r.ready, false);
  assert.deepEqual(asks(r), ['hinge_side']);
  assert.deepEqual(r.questions[0].answers.map((a) => a.patch.hinge_side), ['left', 'right']);
});

test('handle and hinge are different statements', () => {
  const handle = resolveSpec({ ...size(600, 500, 700), max_temp_c: 150, handle_side: 'right' });
  assert.equal(handle.spec.hinge_side, 'left');
  assert.equal(about(handle.readings, 'hinge_side'), 1, 'the conclusion is shown, not hidden');
  assert.equal(handle.raw.hinge_side, undefined, 'and not recorded as something the customer said');

  const both = resolveSpec({ ...size(600, 500, 700), max_temp_c: 150, handle_side: 'left', hinge_side: 'left' });
  assert.equal(both.spec.hinge_side, null);
  assert.equal(both.questions[0].reason, 'conflict');

  const double = resolveSpec({ ...size(1000, 500, 700), max_temp_c: 150, hinge_side: 'left' });
  assert.equal(double.spec.hinge_side, 'both');
  assert.equal(about(double.corrections, 'hinge_side'), 1);
});

test('a number with a likely wrong unit is asked about, not converted', () => {
  const one = resolveSpec({ ...full, inner_height_mm: 70 });
  assert.equal(one.questions[0].reason, 'unit');
  assert.deepEqual(one.questions[0].answers[0].patch, { inner_height_mm: 700 });
  assert.equal(one.raw.inner_height_mm, 70);
  assert.deepEqual(resolveSpec({ ...full, ...size(60, 50, 70) }).questions[0].answers[0].patch, size(600, 500, 700));
  assert.deepEqual(resolveSpec({ ...full, ...size(0.6, 0.5, 0.7) }).questions[0].answers[0].patch, size(600, 500, 700));
  assert.deepEqual(resolveSpec({ ...full, inner_width_mm: 6000 }).questions[0].answers[0].patch, { inner_width_mm: 600 });
  assert.equal(resolveSpec({ ...full, ...size(1200, 600, 150) }).questions[0].reason, 'unit', 'far too flat');
  assert.equal(resolveSpec({ ...full, ...size(2000, 1000, 1800) }).questions.some((q) => q.reason === 'unit'), false, 'large but believable');
});

test('size and volume that disagree are both kept until someone decides', () => {
  const r = resolveSpec({ ...full, capacity_l: 300 });
  assert.equal(r.questions[0].id, 'volume');
  assert.match(r.questions[0].en, /210 L.*300 L/);
  assert.deepEqual(r.questions[0].answers.map((a) => a.drop.length), [1, 3]);
  assert.equal(resolveSpec({ ...full, capacity_l: 200 }).ready, true, 'a rounded volume is fine');
});

test('inside and outside sizes have to fit together', () => {
  const r = resolveSpec({ ...size(800, 600, 900), max_temp_c: 100, hinge_side: 'left', outer_width_mm: 700 });
  const q = r.questions.find((x) => x.id === 'outside');
  assert.match(q.en, /800 mm inside needs 920 mm outside, the limit is 700 mm/);
  const smaller = resolveSpec({ ...r.raw, ...q.answers[0].patch });
  assert.ok(smaller.derived.outer.w <= 700);
  assert.equal(smaller.ready, true);
  const space = resolveSpec({ outer_width_mm: 800, outer_depth_mm: 750, max_temp_c: 200 });
  assert.equal(space.questions[0].id, 'size');
  assert.match(space.questions[0].answers[0].en, /Largest that fits: width 640, depth 510/);
});

test('open fields are asked about first and with the customer\'s own words', () => {
  const r = resolveSpec({ inner_width_mm: 600, inner_depth_mm: 500, hinge_side: 'left' }, { inner_height_mm: { reason: 'two_values', quotes: ['높이 700', '높이 900'], candidates: [700, 900] } });
  assert.deepEqual(asks(r), ['inner_height_mm', 'max_temp_c']);
  assert.match(r.questions[0].en, /"높이 700", "높이 900"/);
  assert.deepEqual(r.questions[0].answers.map((a) => a.patch), [{ inner_height_mm: 700 }, { inner_height_mm: 900 }]);
  assert.equal(r.confirmed.size, false);
});

test('a volume becomes dimensions that match it', () => {
  for (const litres of [30, 72, 150, 400, 1000, 1700]) {
    const r = resolveSpec({ capacity_l: litres, max_temp_c: 100, hinge_side: 'left', site_power: '380v_3ph' });
    assert.ok(Math.abs(r.derived.volumeL - litres) / litres < 0.1, `${litres} L gave ${r.derived.volumeL}`);
    assert.deepEqual(r.blockers, [], `${litres} L`);
  }
  assert.equal(resolveSpec({ capacity_l: 300, inner_width_mm: 800, max_temp_c: 100 }).spec.inner_width_mm, 800);
  assert.equal(about(resolveSpec({ capacity_l: 5000, max_temp_c: 100 }).blockers, 'capacity_l'), 1);
});

test('requests outside the range go to an engineer', () => {
  const big = resolveSpec({ ...full, ...size(2000, 1000, 1800) });
  assert.equal(about(big.blockers, 'inner_width_mm'), 1);
  assert.equal(about(big.blockers, 'inner_height_mm'), 1);
  assert.equal(about(resolveSpec({ ...full, max_temp_c: 600 }).blockers, 'max_temp_c'), 1);
});

test('design rules change the spec and say so in both languages', () => {
  const hot = resolveSpec({ ...full, max_temp_c: 300, window: true });
  assert.equal(hot.spec.window, false);
  assert.match(hot.corrections[0].en, /no window/);
  assert.match(hot.corrections[0].ko, /관찰창/);
  assert.equal(resolveSpec({ ...full, inner_height_mm: 500, shelves: 9 }).spec.shelves, 5);
  assert.equal(resolveSpec({ ...full, inner_width_mm: 1000, door: 'single' }).spec.door, 'double');
  assert.equal(resolveSpec({ ...full, inner_width_mm: 400, door: 'double' }).spec.door, 'single');
  assert.equal(resolveSpec({ ...full, shelves: 0 }).spec.shelves, 0);
});

test('the site is checked: power supply and doorway', () => {
  const large = { ...size(1100, 900, 1400), max_temp_c: 250 };
  assert.deepEqual(asks(resolveSpec(large)), ['site_power']);
  assert.equal(about(resolveSpec({ ...large, site_power: '220v_1ph' }).blockers, 'site_power'), 1);
  assert.equal(resolveSpec({ ...large, site_power: '380v_3ph' }).ready, true);
  assert.equal(about(resolveSpec({ ...full, ...size(900, 800, 1200), doorway_width_mm: 900 }).blockers, 'doorway_width_mm'), 1);
  assert.equal(resolveSpec({ ...full, doorway_width_mm: 900 }).ready, true);
});

test('later statements replace earlier ones that contradict them', () => {
  assert.deepEqual(mergeRaw(full, { inner_height_mm: 900 }), { ...full, inner_height_mm: 900 });
  assert.deepEqual(mergeRaw({ ...size(600, 500, 700), max_temp_c: 200 }, { capacity_l: 300 }), { max_temp_c: 200, capacity_l: 300 });
  assert.deepEqual(mergeRaw({ capacity_l: 300 }, size(600, 500, 700)), size(600, 500, 700));
  assert.deepEqual(mergeRaw({ capacity_l: 300 }, { inner_height_mm: 800 }), { capacity_l: 300, inner_height_mm: 800 });
});

test('unknown fields and unusable values are dropped', () => {
  assert.deepEqual(cleanRaw({ hacked: 1, door: 'sliding', window: 'yes', shelves: 0, quantity: -2, max_temp_c: 'abc', inner_width_mm: '600' }), { inner_width_mm: 600, shelves: 0 });
});

test('the quote adds up and cannot be taken for a real price', () => {
  const q = draftQuote(resolveSpec({ ...full, shelves: 4, casters: true, quantity: 3 }));
  assert.equal(q.unit, Math.round(q.lines.reduce((s, l) => s + l.amount, 0) / 10) * 10);
  assert.equal(q.currency, 'credits', 'never a real currency');
  assert.equal(q.total, q.unit * 3);
  assert.match(q.note, /Not an offer/);
});

test('the work order covers every panel, the quantity and the hinge side', () => {
  const w = workOrder(resolveSpec({ ...size(1000, 700, 1000), max_temp_c: 200, shelves: 5, quantity: 2 }));
  const qty = Object.fromEntries(w.panels.map((p) => [p.part, p.qty]));
  assert.equal(qty['Door, outside skin'], 4);
  assert.equal(qty.Shelf, 10);
  assert.ok(w.steps.some((s) => s.includes('double door')));
  assert.ok(workOrder(resolveSpec({ ...full, hinge_side: 'right' })).steps.some((s) => s.includes('hinge on the right')));
  assert.ok(workOrder(resolveSpec(size(600, 500, 700))).steps.some((s) => s.includes('hinge side not confirmed')));
});
