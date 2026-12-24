import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedRows, compareSheet, drawSheet, drawingNumber, resolveSpec, toDxf, toSvg } from '../engine/index.js';
import { size } from './helpers.js';

const base = { ...size(600, 500, 700), max_temp_c: 200, hinge_side: 'left' };
const samples = [
  base,
  { ...base, casters: true, cable_port: true, recorder: true, window: true, controller: 'touch', hinge_side: 'right' },
  { ...size(1250, 1000, 1600), max_temp_c: 300, shelves: 12 },
  { ...size(250, 250, 250), max_temp_c: 100, shelves: 0 },
  { capacity_l: 5000, max_temp_c: 900, doorway_width_mm: 500, site_power: '220v_1ph', shelves: 99, window: true, quantity: 50, outer_width_mm: 400 },
  { ...size(60, 50, 70) },
  {},
];
const texts = (sheet) => sheet.ops.filter((o) => o.op === 'text').map((o) => o.text);
const inside = (sheet, name) => {
  for (const o of sheet.ops) {
    const points = o.op === 'line' ? [[o.x1, o.y1], [o.x2, o.y2]] : o.op === 'circle' ? [[o.cx - o.r, o.cy - o.r], [o.cx + o.r, o.cy + o.r]] : o.op === 'arrow' ? o.points : [[o.x, o.y]];
    for (const [x, y] of points) assert.ok(Number.isFinite(x) && Number.isFinite(y) && x >= 10 && x <= 410 && y >= 10 && y <= 287, `${name} ${JSON.stringify(o)}`);
  }
};

test('every drawing and every comparison stays inside its sheet', () => {
  for (const a of samples) {
    inside(drawSheet(resolveSpec(a), { date: '2026-01-01', revision: 'A', readBy: 'Offline demo reader' }), JSON.stringify(a));
    for (const b of samples) inside(compareSheet({ result: resolveSpec(a), name: 'Rev. A' }, { result: resolveSpec(b), name: 'Rev. B' }), JSON.stringify([a, b]));
  }
});

test('the dimensions on the drawing are the ones in the spec', () => {
  const r = resolveSpec(base);
  const t = texts(drawSheet(r));
  for (const v of [r.derived.outer.w, r.derived.outer.d, r.derived.outer.h]) assert.ok(t.includes(String(v)));
  assert.ok(t.includes('inside 600') && t.includes('inside 500') && t.includes('inside 700'));
});

test('hinge and handle are drawn only when they are settled, and on the right sides', () => {
  const open = texts(drawSheet(resolveSpec({ ...base, hinge_side: undefined })));
  assert.ok(open.includes('Hinge side not confirmed') && !open.includes('hinge') && !open.includes('handle'));
  const place = (side) => {
    const ops = drawSheet(resolveSpec({ ...base, hinge_side: side })).ops;
    return ops.find((o) => o.text === 'hinge').x < ops.find((o) => o.text === 'handle').x ? 'left' : 'right';
  };
  assert.equal(place('left'), 'left');
  assert.equal(place('right'), 'right');
});

test('the drawing says who read the message', () => {
  assert.ok(texts(drawSheet(resolveSpec(base), { readBy: 'Offline demo reader' })).includes('Offline demo reader'));
  assert.ok(texts(drawSheet(resolveSpec(base))).includes('Entered by hand'));
});

test('a comparison shows what went, what came and what stayed', () => {
  const [a, b] = [resolveSpec(base), resolveSpec({ ...base, inner_height_mm: 900, hinge_side: 'right' })];
  const sheet = compareSheet({ result: a, name: 'Rev. A' }, { result: b, name: 'Rev. B' });
  const layers = (layer) => sheet.ops.filter((o) => o.layer === layer);
  assert.ok(layers('removed').length && layers('added').length && layers('same').length);
  assert.deepEqual(layers('olddim').filter((o) => o.op === 'text').map((o) => o.text), ['1080', 'inside 700']);
  assert.deepEqual(layers('newdim').filter((o) => o.op === 'text').map((o) => o.text), ['1280', 'inside 900']);
  assert.ok(layers('same').some((o) => o.text === '760'), 'an unchanged dimension appears once');
  assert.deepEqual(changedRows(a, b).slice(0, 1), [['Inside W x D x H', '600 x 500 x 700 mm', '600 x 500 x 900 mm']]);

  const none = compareSheet({ result: a, name: 'Rev. A' }, { result: a, name: 'Rev. B' });
  const drawn = none.ops.filter((o) => ['removed', 'added'].includes(o.layer));
  assert.equal(drawn.length, 2, 'only the two lines of the legend');
});

test('SVG and DXF contain the same lines, circles and texts', () => {
  const r = resolveSpec(samples[1]);
  for (const sheet of [drawSheet(r), compareSheet({ result: resolveSpec(base), name: 'A' }, { result: r, name: 'B' })]) {
    const count = (op) => sheet.ops.filter((o) => o.op === op).length;
    const dxf = toDxf(sheet).split('\r\n');
    const entities = dxf.slice(dxf.lastIndexOf('ENTITIES'));
    const inDxf = (name) => entities.filter((v, i) => v === name && entities[i - 1].trim() === '0').length;
    assert.equal(toSvg(sheet).match(/<line /g).length, count('line'));
    assert.equal(inDxf('LINE'), count('line'));
    assert.equal(inDxf('CIRCLE'), count('circle'));
    assert.equal(inDxf('TEXT'), count('text'));
    const table = new Set(dxf.slice(0, dxf.lastIndexOf('ENTITIES')));
    for (const o of sheet.ops) assert.ok(table.has(o.layer.toUpperCase()), `layer ${o.layer} is declared`);
  }
});

test('the DXF is plain ASCII, at full size, and keeps Korean names', () => {
  const r = resolveSpec(base);
  const dxf = toDxf(drawSheet(r, { approval: { name: '전명호', date: '2026-01-02' } }));
  assert.match(dxf, /^[\x00-\x7e]*$/);
  assert.ok(dxf.endsWith('EOF\r\n'));
  assert.ok(dxf.includes('\\U+C804\\U+BA85\\U+D638, 2026-01-02'));
  const lines = dxf.split('\r\n');
  const widths = [];
  for (let i = 0; i < lines.length - 1; i++) if (lines[i] === 'LINE' && lines[i + 2] === 'OUTLINE') widths.push(Math.abs(Number(lines[i + 10]) - Number(lines[i + 4])));
  assert.ok(widths.some((w) => Math.abs(w - r.derived.outer.w) < 0.01), 'one outline is as wide as the oven');
});

test('a changed spec gets a new drawing number', () => {
  const a = drawingNumber(resolveSpec(base));
  assert.equal(a, drawingNumber(resolveSpec({ ...base })));
  assert.notEqual(a, drawingNumber(resolveSpec({ ...base, hinge_side: 'right' })));
});

test('only an approved drawing carries a name, and names cannot break the SVG', () => {
  assert.ok(texts(drawSheet(resolveSpec(base))).includes('Draft'));
  const sheet = drawSheet(resolveSpec(base), { approval: { name: '<script>x</script>', date: '2026-01-02' } });
  assert.ok(!texts(sheet).includes('Draft'));
  assert.ok(!toSvg(sheet).includes('<script>'));
});
