import { BUILD, PRODUCT } from './catalog.js';
import { FIELD } from './fields.js';

/**
 * Builds an A3 approval drawing as one flat list of lines, circles and texts, in sheet
 * millimetres with y pointing up. svg.js and dxf.js both draw this same list, so the
 * picture on screen and the CAD file cannot drift apart.
 */
export const SHEET = { w: 420, h: 297 };
const FRAME = 10;
const COLUMN = 292; // the info column starts here
const SCALES = [5, 10, 15, 20, 25, 30, 40, 50];
const VIEWS = ['front', 'side', 'top'];

const line = (layer, x1, y1, x2, y2) => ({ op: 'line', layer, x1, y1, x2, y2 });
const circle = (layer, cx, cy, r) => ({ op: 'circle', layer, cx, cy, r });
/** A rectangle without its left edge, for hidden parts whose left edge lies on an outline. */
const openLeft = (layer, x, y, w, h) => [line(layer, x, y, x + w, y), line(layer, x + w, y, x + w, y + h), line(layer, x + w, y + h, x, y + h)];
const rect = (layer, x, y, w, h) => [
  line(layer, x, y, x + w, y), line(layer, x + w, y, x + w, y + h),
  line(layer, x + w, y + h, x, y + h), line(layer, x, y + h, x, y),
];

/** Front, right side and top view in real millimetres. */
export function buildViews({ spec, derived }) {
  const { inner_width_mm: w, inner_depth_mm: d, inner_height_mm: h } = spec;
  const { outer, wall, legs, leaves } = derived;
  const { w: W, d: D, h: H } = outer;
  const { doorThickness: T, handleDepth, controlPanel, ventRadius: R, ventHeight } = BUILD;
  const doorH = h + 2 * wall;
  const panelY = legs + doorH;
  const leafW = W / leaves;
  const shelfYs = Array.from({ length: spec.shelves }, (_, i) => legs + wall + (h * (i + 1)) / (spec.shelves + 1));
  const handleH = Math.min(260, doorH * 0.4);
  const handleY = legs + doorH / 2 - handleH / 2;
  // Double doors meet in the middle. A single door has its handle opposite the hinge. As long as
  // the hinge side is not settled, neither is drawn.
  const hinge = spec.hinge_side;
  const handleXs = { both: [W / 2 - 62, W / 2 + 38], left: [W - 62], right: [38] }[hinge] ?? [];
  const ventY = T + (D - T) * 0.6;

  const base = (xs) => xs.flatMap((x) => (spec.casters
    ? [circle('outline', x, legs * 0.42, legs * 0.42), ...rect('outline', x - 30, legs * 0.84, 60, legs * 0.16)]
    : rect('outline', x - 24, 0, 48, legs)));

  const front = [
    ...base([70, W - 70]),
    ...rect('outline', 0, legs, W, H - legs),
    line('outline', 0, panelY, W, panelY),
    ...rect('hidden', wall, legs + wall, w, h),
    ...shelfYs.map((y) => line('hidden', wall, y, wall + w, y)),
    ...rect('outline', W / 2 - R, H, 2 * R, ventHeight),
    line('center', W / 2, legs - 40, W / 2, H + ventHeight + 40),
  ];
  for (let i = 0; i < leaves; i++) {
    const x = i * leafW;
    front.push(...rect('outline', x + 6, legs + 6, leafW - 12, doorH - 12));
    if (spec.window) {
      const ww = leafW * 0.46;
      const wh = doorH * 0.42;
      front.push(...rect('outline', x + (leafW - ww) / 2, legs + (doorH - wh) / 2, ww, wh));
      front.push(...rect('thin', x + (leafW - ww) / 2 + 14, legs + (doorH - wh) / 2 + 14, ww - 28, wh - 28));
    }
  }
  const hingeXs = { both: [0, W - 14], left: [0], right: [W - 14] }[hinge] ?? [];
  for (const x of hingeXs) for (const f of [0.14, 0.82]) front.push(...rect('thin', x, legs + doorH * f, 14, 60));
  for (const x of handleXs) front.push(...rect('outline', x, handleY, 24, handleH));
  // Controls: a display whose size follows the controller, a switch and a lamp
  const dw = { basic: 110, program: 150, touch: 220 }[spec.controller];
  const cy = panelY + controlPanel / 2;
  front.push(...rect('thin', W / 2 - dw / 2, cy - 45, dw, 90));
  front.push(circle('thin', W / 2 + dw / 2 + 45, cy + 18, 14), circle('thin', W / 2 + dw / 2 + 45, cy - 24, 14));
  if (spec.recorder) front.push(...rect('thin', 40, cy - 50, Math.min(100, W / 2 - dw / 2 - 60), 100));

  const side = [
    ...base([T + 70, D - 70]),
    ...rect('outline', T, legs, D - T, H - legs),
    ...rect('outline', 0, legs + 6, T, doorH - 12),
    ...rect('outline', -handleDepth, handleY, 16, handleH),
    line('outline', -handleDepth + 16, handleY + 24, 0, handleY + 24),
    line('outline', -handleDepth + 16, handleY + handleH - 24, 0, handleY + handleH - 24),
    ...openLeft('hidden', T, legs + wall, d, h),
    ...openLeft('hidden', T + d, legs + wall, BUILD.rearDuct, h),
    circle('hidden', T + d + BUILD.rearDuct / 2, legs + wall + h / 2, Math.min(38, h * 0.1)),
    ...shelfYs.map((y) => line('hidden', T, y, T + d, y)),
    ...rect('outline', ventY - R, H, 2 * R, ventHeight),
  ];
  if (spec.cable_port) side.push(circle('outline', T + d * 0.6, legs + wall + h * 0.5, 25), circle('thin', T + d * 0.6, legs + wall + h * 0.5, 17));

  const top = [
    ...rect('outline', 0, T, W, D - T),
    ...Array.from({ length: leaves }, (_, i) => rect('outline', i * leafW + 6, 0, leafW - 12, T)).flat(),
    ...handleXs.flatMap((x) => rect('outline', x, -handleDepth, 24, handleDepth)),
    line('hidden', wall, T, wall, T + d), line('hidden', wall, T + d, wall + w, T + d), line('hidden', wall + w, T + d, wall + w, T),
    circle('outline', W / 2, ventY, R),
    line('center', W / 2, -90, W / 2, D + 40),
    line('center', W / 2 - 60, ventY, W / 2 + 60, ventY),
  ];

  // Labels: x and y are on the part, dx and dy are on paper in mm.
  const low = legs + 6;
  const labels = hinge === 'left' || hinge === 'right' ? [
    { layer: 'text', x: hinge === 'left' ? 6 : W - 6, y: low, dx: hinge === 'left' ? 1.6 : -1.6, dy: 1.6, anchor: hinge === 'left' ? 'start' : 'end', text: 'hinge' },
    { layer: 'text', x: hinge === 'left' ? W - 6 : 6, y: low, dx: hinge === 'left' ? -1.6 : 1.6, dy: 1.6, anchor: hinge === 'left' ? 'end' : 'start', text: 'handle' },
  ] : hinge === null ? [
    { layer: 'center', x: W / 2, y: low, dx: 0, dy: 1.8, anchor: 'middle', text: 'Hinge side not confirmed' },
  ] : [];

  // Dimensions: `from` is the edge of the part, `off` is the distance on paper in mm.
  return {
    front: { w: W, h: H, items: front, labels, dims: [
      { dir: 'h', a: 0, b: W, from: 0, off: -9, text: String(W) },
      { dir: 'v', a: 0, b: H, from: 0, off: -11, text: String(H) },
      { dir: 'h', a: wall, b: wall + w, from: legs + wall + h, to: H + ventHeight, off: 6, text: `inside ${w}` },
      { dir: 'v', a: legs + wall, b: legs + wall + h, from: wall + w, to: W, off: 8, text: `inside ${h}` },
    ] },
    side: { w: D, h: H, items: side, dims: [
      { dir: 'h', a: 0, b: D, from: 0, off: -9, text: String(D) },
      { dir: 'h', a: T, b: T + d, from: legs + wall + h, to: H + ventHeight, off: 6, text: `inside ${d}` },
    ] },
    top: { w: W, h: D, items: top, dims: [] },
  };
}

/** Where the three views go on the sheet. With two sets of views it makes room for both. */
function pickLayout(sets, extra = 0) {
  const size = Object.fromEntries(VIEWS.map((name) => [name, {
    w: Math.max(...sets.map((v) => v[name].w)), h: Math.max(...sets.map((v) => v[name].h)),
  }]));
  const zone = { x: FRAME, y: FRAME, w: COLUMN - FRAME, h: SHEET.h - 2 * FRAME };
  const gap = { x: 30, y: 30 };
  const margin = { left: 22 + extra, right: 12, bottom: 22 + extra, top: 10 };
  gap.x += extra;
  gap.y += extra;
  for (const s of SCALES) {
    const usedW = (size.front.w + size.side.w) / s + gap.x;
    const usedH = (size.front.h + size.top.h) / s + gap.y;
    const freeW = zone.w - margin.left - margin.right;
    const freeH = zone.h - margin.bottom - margin.top;
    if ((usedW <= freeW && usedH <= freeH) || s === SCALES.at(-1)) {
      const x = zone.x + margin.left + Math.max(0, (freeW - usedW) / 2);
      const y = zone.y + margin.bottom + Math.max(0, (freeH - usedH) / 2);
      // Third-angle projection: top view above the front view, right side view to its right.
      return {
        scale: s,
        size,
        front: [x, y],
        side: [x + size.front.w / s + gap.x, y],
        top: [x, y + size.front.h / s + gap.y],
      };
    }
  }
}

function dimensionOps(dim, s, [ox, oy]) {
  const ops = [];
  const arrow = 2.4;
  const half = 0.45;
  const edge = (dim.to ?? dim.from) / s;
  if (dim.dir === 'h') {
    const [x1, x2] = [ox + dim.a / s, ox + dim.b / s];
    const y = oy + edge + dim.off;
    const dirn = Math.sign(dim.off);
    const start = oy + dim.from / s + dirn;
    ops.push(line('dim', x1, start, x1, y + 1.5 * dirn), line('dim', x2, start, x2, y + 1.5 * dirn), line('dim', x1, y, x2, y));
    ops.push({ op: 'arrow', layer: 'dim', points: [[x1, y], [x1 + arrow, y + half], [x1 + arrow, y - half]] });
    ops.push({ op: 'arrow', layer: 'dim', points: [[x2, y], [x2 - arrow, y + half], [x2 - arrow, y - half]] });
    ops.push({ op: 'text', layer: 'dim', x: (x1 + x2) / 2, y: y + 1, size: 3, text: dim.text, anchor: 'middle' });
  } else {
    const [y1, y2] = [oy + dim.a / s, oy + dim.b / s];
    const x = ox + edge + dim.off;
    const dirn = Math.sign(dim.off);
    const start = ox + dim.from / s + dirn;
    ops.push(line('dim', start, y1, x + 1.5 * dirn, y1), line('dim', start, y2, x + 1.5 * dirn, y2), line('dim', x, y1, x, y2));
    ops.push({ op: 'arrow', layer: 'dim', points: [[x, y1], [x - half, y1 + arrow], [x + half, y1 + arrow]] });
    ops.push({ op: 'arrow', layer: 'dim', points: [[x, y2], [x - half, y2 - arrow], [x + half, y2 - arrow]] });
    ops.push({ op: 'text', layer: 'dim', x: x - 1, y: (y1 + y2) / 2, size: 3, text: dim.text, anchor: 'middle', rotate: 90 });
  }
  return ops;
}

const place = (item, s, [ox, oy]) => (item.op === 'line'
  ? line(item.layer, ox + item.x1 / s, oy + item.y1 / s, ox + item.x2 / s, oy + item.y2 / s)
  : circle(item.layer, ox + item.cx / s, oy + item.cy / s, item.r / s));

const HINGE = { both: 'Both sides', left: 'Left', right: 'Right' };

export function specRows({ spec, derived, confirmed }) {
  const guess = confirmed.size ? '' : ' (not confirmed)';
  const extras = ['casters', 'cable_port', 'recorder', 'calibration_certificate'].filter((k) => spec[k]).map((k) => FIELD[k].label);
  return [
    ['Inside W x D x H', `${spec.inner_width_mm} x ${spec.inner_depth_mm} x ${spec.inner_height_mm} mm${guess}`],
    ['Outside W x D x H', `${derived.outer.w} x ${derived.outer.d} x ${derived.outer.h} mm`],
    ['Volume', `${Math.round(derived.volumeL)} L`],
    ['Temperature', confirmed.temperature ? `up to ${spec.max_temp_c} °C, ${spec.temp_class_c} °C class` : `${spec.temp_class_c} °C class (not confirmed)`],
    ['Insulation', `${derived.wall} mm`],
    ['Inside material', FIELD.inner_material.options[spec.inner_material]],
    ['Door', `${FIELD.door.options[spec.door]}, ${spec.window ? 'with a window' : 'no window'}`],
    ['Hinge, from the front', HINGE[spec.hinge_side] ?? 'Not confirmed'],
    ['Shelves', String(spec.shelves)],
    ['Controller', FIELD.controller.options[spec.controller]],
    ['Heater', `${derived.heaterKw} kW, ${FIELD.site_power.options[derived.power]}`],
    ['Extras', extras.length ? extras.join(', ') : 'None'],
    ['Weight', `about ${derived.weightKg} kg`],
    ['Quantity', String(spec.quantity)],
  ];
}

export function wrap(text, width) {
  const out = [];
  let row = '';
  for (const word of String(text).split(' ')) {
    if (row && (row + ' ' + word).length > width) { out.push(row); row = word; } else row = row ? `${row} ${word}` : word;
  }
  if (row) out.push(row);
  return out;
}

export function drawingNumber(result) {
  const { spec } = result;
  let hash = 0x811c9dc5; // FNV-1a over the whole spec, so any change gives a new number
  for (const ch of JSON.stringify(spec)) hash = Math.imul(hash ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return `${PRODUCT.code}-${spec.inner_width_mm}-${spec.inner_depth_mm}-${spec.inner_height_mm}-${hash.toString(16).padStart(8, '0').slice(0, 6).toUpperCase()}`;
}

const label = { front: 'Front', side: 'Right side', top: 'Top' };
const textOp = (layer, x, y, size, str, anchor = 'start') => ({ op: 'text', layer, x, y, size, text: String(str), anchor });

/** Lines, circles and labels of the three views, without their dimensions. */
function partOps(views, layout) {
  const s = layout.scale;
  return VIEWS.flatMap((name) => {
    const [ox, oy] = layout[name];
    return [
      ...views[name].items.map((i) => place(i, s, layout[name])),
      ...(views[name].labels ?? []).map((l) => textOp(l.layer, ox + l.x / s + l.dx, oy + l.y / s + l.dy, 2.4, l.text, l.anchor)),
    ];
  });
}

function viewNames(layout, below = 17) {
  const { scale: s, size } = layout;
  return [
    textOp('text', layout.front[0] + size.front.w / s / 2, layout.front[1] - below, 3.4, label.front, 'middle'),
    textOp('text', layout.side[0] + size.side.w / s / 2, layout.side[1] - below, 3.4, label.side, 'middle'),
    textOp('text', layout.top[0] + size.top.w / s + 4, layout.top[1] + size.top.h / s - 3.4, 3.4, label.top),
  ];
}

const frame = () => [
  ...rect('outline', FRAME, FRAME, SHEET.w - 2 * FRAME, SHEET.h - 2 * FRAME),
  line('outline', COLUMN, FRAME, COLUMN, SHEET.h - FRAME),
];

/** Every point that still needs a person, in the order it should be settled. */
export function remarks(result) {
  return [
    ...result.blockers.map((b) => b.en),
    ...result.questions.map((q) => `Open: ${q.en}`),
    ...result.corrections.map((c) => c.en),
    ...result.readings.map((r) => r.en),
  ];
}

/**
 * @param {object} result  From resolveSpec.
 * @param {{date?: string, revision?: string, readBy?: string, approval?: {name: string, date: string}}} [info]
 */
export function drawSheet(result, info = {}) {
  const views = buildViews(result);
  const layout = pickLayout([views]);
  const s = layout.scale;
  const ops = [
    ...frame(),
    ...partOps(views, layout),
    ...VIEWS.flatMap((name) => views[name].dims.flatMap((d) => dimensionOps(d, s, layout[name]))),
    ...viewNames(layout),
  ];
  const text = (...a) => ops.push(textOp(...a));
  const right = SHEET.w - FRAME;

  // Spec table
  let y = SHEET.h - FRAME - 7;
  text('text', COLUMN + 4, y, 4, 'Spec');
  y -= 3;
  for (const [k, v] of [...specRows(result), ['Read by', info.readBy ?? 'Entered by hand']]) {
    ops.push(line('thin', COLUMN, y, right, y));
    const rows = wrap(v, 44);
    text('text', COLUMN + 4, y - 4.4, 2.6, k);
    rows.forEach((row, i) => text('text', COLUMN + 37, y - 4.4 - i * 4, 2.6, row));
    y -= 6.4 + (rows.length - 1) * 4;
  }
  ops.push(line('thin', COLUMN, y, right, y));

  // What a person has to look at before this can be approved
  const notes = remarks(result);
  y -= 7;
  text('text', COLUMN + 4, y, 3.4, 'Remarks');
  const floor = FRAME + 58;
  const rows = (notes.length ? notes : ['None. The request fits the standard rules.']).flatMap((r) => wrap(r, 66).map((t, i) => (i ? t : `- ${t}`)));
  for (const [i, row] of rows.entries()) {
    y -= 4.2;
    if (y - 4.2 < floor && i < rows.length - 1) { text('text', COLUMN + 4, y, 2.5, '- More on the page.'); break; }
    text('text', COLUMN + 4, y, 2.5, row);
  }

  // Title block
  const by = FRAME;
  const bh = 50;
  ops.push(...rect('outline', COLUMN, by, right - COLUMN, bh));
  for (const dy of [13, 24, 35]) ops.push(line('thin', COLUMN, by + dy, right, by + dy));
  const mid = COLUMN + (right - COLUMN) / 2;
  ops.push(line('thin', mid, by, mid, by + 35));
  const cell = (x, cy, k, v, size = 3.1) => { text('text', x + 3, cy + 6.9, 2, k); text('text', x + 3, cy + 2.6, size, v); };
  text('text', COLUMN + 3, by + 41.5, 4.6, PRODUCT.name);
  cell(COLUMN, by + 24, 'Drawing number', drawingNumber(result), 2.8);
  cell(mid, by + 24, 'Date and revision', [info.date, info.revision && `Rev. ${info.revision}`].filter(Boolean).join(', '));
  cell(COLUMN, by + 13, 'Scale', `1:${s} on A3`);
  cell(mid, by + 13, 'Units', 'mm');
  text('text', COLUMN + 3, by + 8.6, 2, 'Projection');
  projectionSymbol(ops, COLUMN + 26, by + 6);
  if (info.approval) {
    text('text', mid + 3, by + 8.6, 2, 'Demo review only');
    text('text', mid + 3, by + 3.2, 3.1, `${info.approval.name}, ${info.approval.date}`);
  } else {
    text('center', mid + 3, by + 7.4, 3.4, 'Draft');
    text('center', mid + 3, by + 3, 2.4, 'Not approved for production');
  }

  return { ...SHEET, scale: s, number: drawingNumber(result), title: `Approval drawing ${drawingNumber(result)} with front, right side and top view`, ops };
}

/** Rows of the spec table that differ, in the order of the table. */
export function changedRows(before, after) {
  const old = new Map(specRows(before));
  return specRows(after).filter(([k, v]) => old.get(k) !== v).map(([k, v]) => [k, old.get(k), v]);
}

/**
 * Both states of a spec on one sheet at the same scale and origin. A line that exists in
 * both is grey, one that is gone is red, a new one is blue.
 *
 * @param {{result: object, name: string}} before
 * @param {{result: object, name: string}} after
 */
export function compareSheet(before, after) {
  const [a, b] = [buildViews(before.result), buildViews(after.result)];
  const layout = pickLayout([a, b], 6);
  const key = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  const oldOps = partOps(a, layout);
  const newOps = partOps(b, layout);
  const inNew = new Set(newOps.map(key));
  const inOld = new Set(oldOps.map(key));
  const paint = (ops, layer) => ops.map((o) => ({ ...o, layer }));

  // A dimension that keeps its value is shown once. A changed one is shown twice, with the
  // old number further out. Both stay clear of the larger of the two outlines.
  const dims = VIEWS.flatMap((name) => b[name].dims.flatMap((dim, i) => {
    const to = dim.to === undefined ? undefined : Math.max(dim.to, a[name].dims[i].to);
    const [was, now] = [{ ...a[name].dims[i], to }, { ...dim, to }];
    if (was.text === now.text) return paint(dimensionOps(now, layout.scale, layout[name]), 'same');
    const outwards = { ...was, off: was.off + Math.sign(was.off) * 6 };
    return [
      ...paint(dimensionOps(outwards, layout.scale, layout[name]), 'olddim'),
      ...paint(dimensionOps(now, layout.scale, layout[name]), 'newdim'),
    ];
  }));
  const ops = [
    ...frame(),
    ...paint(newOps.filter((o) => inOld.has(key(o))), 'same'),
    ...paint(oldOps.filter((o) => !inNew.has(key(o))), 'removed'),
    ...paint(newOps.filter((o) => !inOld.has(key(o))), 'added'),
    ...dims,
    ...viewNames(layout, 21),
  ];
  const right = SHEET.w - FRAME;
  let y = SHEET.h - FRAME - 8;
  const text = (...t) => ops.push(textOp(...t));
  text('text', COLUMN + 4, y, 4, `${before.name} and ${after.name}`);
  for (const [layer, words] of [['removed', `Only in ${before.name}`], ['added', `Only in ${after.name}`], ['same', 'In both']]) {
    y -= 6;
    ops.push(line(layer, COLUMN + 4, y + 1, COLUMN + 16, y + 1));
    text('text', COLUMN + 20, y, 2.8, words);
  }
  y -= 5;
  const rows = changedRows(before.result, after.result);
  if (!rows.length) text('text', COLUMN + 4, y - 5, 2.8, 'The spec is the same in both.');
  for (const [k, was, now] of rows) {
    const [w1, w2] = [wrap(was, 58), wrap(now, 58)];
    const need = 6 + (w1.length + w2.length) * 4.2;
    if (y - need < FRAME + 10) { text('text', COLUMN + 4, y - 4, 2.6, 'More changes in the table on the page.'); break; }
    ops.push(line('thin', COLUMN, y, right, y));
    text('text', COLUMN + 4, y - 4.2, 2.6, k);
    w1.forEach((t, i) => text('removed', COLUMN + 8, y - 8.4 - i * 4.2, 2.6, t));
    w2.forEach((t, i) => text('added', COLUMN + 8, y - 8.4 - (w1.length + i) * 4.2, 2.6, t));
    y -= need;
  }
  text('center', COLUMN + 4, FRAME + 4, 2.8, 'For review. Not a production drawing.');
  return { ...SHEET, scale: layout.scale, number: `compare-${before.name}-${after.name}`.replace(/[^A-Za-z0-9-]+/g, ''), title: `Drawing of ${before.name} laid over ${after.name}`, ops };
}

/** Third-angle symbol: end view of a cone on the left, side view on the right. */
function projectionSymbol(ops, x, y) {
  ops.push(circle('thin', x, y, 3.4), circle('thin', x, y, 1.7));
  ops.push(line('thin', x + 6, y - 1.7, x + 6, y + 1.7), line('thin', x + 14, y - 3.4, x + 14, y + 3.4));
  ops.push(line('thin', x + 6, y + 1.7, x + 14, y + 3.4), line('thin', x + 6, y - 1.7, x + 14, y - 3.4));
  ops.push(line('center', x - 5, y, x + 16.5, y), line('center', x, y - 5, x, y + 5));
}
