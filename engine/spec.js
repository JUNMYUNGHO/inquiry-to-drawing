import {
  ASSUMED, BUILD, DOOR, DOORWAY_CLEARANCE, PLAUSIBLE_RATIO, PLAUSIBLE_SIZE, PROPORTION, QUANTITY, SHELF,
  SINGLE_PHASE_LIMIT_KW, SIZE_LIMITS, SIZE_STEP, TEMP_CLASSES, VOLUME_TOLERANCE, heaterKw,
} from './catalog.js';
import { FIELD, FIELDS, INNER, OUTER, cleanRaw } from './fields.js';

const AXIS = ['w', 'd', 'h'];
const AXIS_KO = ['폭', '깊이', '높이'];
const AXIS_EN = ['width', 'depth', 'height'];
const OTHER = { left: 'right', right: 'left' };
const SIDE_KO = { left: '왼쪽', right: '오른쪽' };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toStep = (v) => Math.round(v / SIZE_STEP) * SIZE_STEP;
const quoteList = (quotes, lang) => (quotes?.length ? (lang === 'ko' ? ` (${quotes.map((q) => `"${q}"`).join(', ')})` : ` (${quotes.map((q) => `"${q}"`).join(', ')})`) : '');

/**
 * Turn what the customer said into a spec that can be drawn, and list everything that
 * still stands between it and an approval.
 *
 * @param {object} input  What the customer said, field by field.
 * @param {Record<string, {reason: string, quotes?: string[]}>} openInput  Fields the
 *   customer mentioned without settling them. They are asked about, never guessed.
 *
 * - `questions`: what to ask the customer, most important first
 * - `corrections`: what a design rule changed
 * - `blockers`: what an engineer has to decide
 * - `readings`: what follows from the customer's words without being said
 */
export function resolveSpec(input = {}, openInput = {}) {
  const raw = cleanRaw(input);
  const open = Object.fromEntries(Object.entries(openInput ?? {}).filter(([k]) => FIELD[k] && !(k in raw)));
  const questions = [];
  const corrections = [];
  const blockers = [];
  const readings = [];
  const correct = (field, en, ko) => corrections.push({ field, en, ko });
  const block = (field, en, ko) => blockers.push({ field, en, ko });
  const ask = (q) => questions.push({ answers: [], ...q });

  const spec = {};

  // 1. Units. A number that cannot be right is asked about, not converted.
  const doubts = findUnitDoubts(raw);
  if (doubts.length) ask(unitQuestion(raw, doubts));
  const doubtful = new Set(doubts.map((d) => d.field));

  // 2. Inside size
  const asked = INNER.map((k) => raw[k]);
  const known = asked.filter((v) => v !== undefined).length;
  const filled = fillSize(asked, raw.capacity_l);
  INNER.forEach((key, i) => {
    const [lo, hi] = SIZE_LIMITS[key];
    const want = filled[i];
    const got = clamp(toStep(want), lo, hi);
    if (!doubtful.has(key)) {
      if (want < lo || want > hi) {
        block(key, `${FIELD[key].label} ${Math.round(want)} mm is outside the standard range of ${lo} to ${hi} mm. The drawing shows ${got} mm.`,
          `${FIELD[key].ko} ${Math.round(want)} mm는 표준 범위(${lo}~${hi} mm)를 벗어납니다. 도면에는 ${got} mm로 표시했습니다.`);
      } else if (asked[i] !== undefined && got !== want) {
        correct(key, `${FIELD[key].label} ${want} mm was rounded to ${got} mm.`, `${FIELD[key].ko} ${want} mm를 ${got} mm로 맞췄습니다.`);
      }
    }
    spec[key] = got;
  });

  const statedL = known === 3 ? asked.reduce((p, v) => p * v, 1) / 1e6 : null;
  if (raw.capacity_l && known === 3 && !doubts.length && Math.abs(statedL - raw.capacity_l) / Math.max(statedL, raw.capacity_l) > VOLUME_TOLERANCE) {
    const size = asked.join(' × ');
    ask({
      id: 'volume', fields: [...INNER, 'capacity_l'], reason: 'conflict',
      en: `The inside size ${size} mm is ${round(statedL)} L, but the message also asks for ${raw.capacity_l} L. Which one counts?`,
      ko: `내부 ${size} mm는 ${round(statedL)} L인데 용량은 ${raw.capacity_l} L로 적혀 있습니다. 어느 쪽을 기준으로 할까요?`,
      answers: [
        { en: `Keep ${size} mm`, ko: `${size} mm 기준`, drop: ['capacity_l'] },
        { en: `Keep ${raw.capacity_l} L`, ko: `${raw.capacity_l} L 기준`, drop: INNER },
      ],
    });
  } else if (raw.capacity_l && known < 3) {
    const got = INNER.reduce((p, k) => p * spec[k], 1) / 1e6;
    if (Math.abs(got - raw.capacity_l) / raw.capacity_l > VOLUME_TOLERANCE) {
      block('capacity_l', `${raw.capacity_l} L cannot be reached with the standard sizes. The drawing shows ${round(got)} L.`,
        `${raw.capacity_l} L는 표준 크기로 만들 수 없습니다. 도면에는 ${round(got)} L로 표시했습니다.`);
    }
  }

  // 3. Temperature
  const temp = raw.max_temp_c;
  const top = TEMP_CLASSES.at(-1);
  const tempClass = TEMP_CLASSES.find((c) => c.max >= (temp ?? ASSUMED.temp_c)) ?? top;
  if (temp > top.max) block('max_temp_c', `${temp} °C is above the highest class, ${top.max} °C.`, `${temp}℃는 가장 높은 등급(${top.max}℃)을 넘습니다.`);
  spec.max_temp_c = temp ?? null;
  spec.temp_class_c = tempClass.max;
  spec.inner_material = raw.inner_material ?? 'sus304';

  // 4. Door and window
  const width = spec.inner_width_mm;
  spec.door = raw.door ?? (width > DOOR.autoDoubleOver ? 'double' : 'single');
  if (spec.door === 'single' && width > DOOR.doubleOver) {
    spec.door = 'double';
    correct('door', `An inside width over ${DOOR.doubleOver} mm needs a double door.`, `내부 폭이 ${DOOR.doubleOver} mm를 넘으면 양문으로 제작합니다.`);
  }
  if (spec.door === 'double' && width < DOOR.singleUnder) {
    spec.door = 'single';
    correct('door', `An inside width under ${DOOR.singleUnder} mm only takes a single door.`, `내부 폭이 ${DOOR.singleUnder} mm보다 작으면 단문만 가능합니다.`);
  }
  resolveHinge(raw, open, spec, { ask, correct, readings });
  spec.window = raw.window ?? false;
  if (spec.window && tempClass === top) {
    spec.window = false;
    correct('window', `The ${top.max} °C class has no window in the door.`, `${top.max}℃ 등급에는 관찰창을 넣을 수 없습니다.`);
  }

  // 5. Shelves and the rest
  const most = clamp(Math.floor(spec.inner_height_mm / SHELF.pitch) - 1, 1, SHELF.most);
  spec.shelves = raw.shelves ?? Math.min(SHELF.included, most);
  if (spec.shelves > most) {
    correct('shelves', `${spec.shelves} shelves were reduced to ${most}, because shelves need ${SHELF.pitch} mm between them.`,
      `선반 간격이 ${SHELF.pitch} mm 이상이어야 해서 ${spec.shelves}단을 ${most}단으로 줄였습니다.`);
    spec.shelves = most;
  }
  spec.controller = raw.controller ?? 'basic';
  for (const key of ['casters', 'cable_port', 'recorder', 'calibration_certificate']) spec[key] = raw[key] ?? false;
  spec.quantity = clamp(raw.quantity ?? 1, ...QUANTITY);
  if (raw.quantity > QUANTITY[1]) {
    block('quantity', `${raw.quantity} units is more than one standard order of ${QUANTITY[1]}.`, `${raw.quantity}대는 한 번에 주문할 수 있는 ${QUANTITY[1]}대를 넘습니다.`);
  }

  const derived = derive(spec, tempClass);

  // 6. The customer's site
  if (known > 0 || raw.capacity_l) checkOutside(raw, spec, derived, known, ask);
  if (raw.site_power === '220v_1ph' && derived.power === '380v_3ph') {
    block('site_power', `The heater needs ${derived.heaterKw} kW, which is more than a 220 V single-phase supply can run (${SINGLE_PHASE_LIMIT_KW} kW).`,
      `히터가 ${derived.heaterKw} kW라서 단상 220V로 쓸 수 있는 ${SINGLE_PHASE_LIMIT_KW} kW를 넘습니다.`);
  }
  if (raw.doorway_width_mm && !doubtful.has('doorway_width_mm')) {
    const narrow = Math.min(derived.outer.w, derived.outer.d);
    if (narrow + DOORWAY_CLEARANCE > raw.doorway_width_mm) {
      block('doorway_width_mm', `The unit is ${narrow} mm on its narrow side and does not fit through a ${raw.doorway_width_mm} mm doorway with ${DOORWAY_CLEARANCE} mm of clearance.`,
        `제품의 좁은 쪽이 ${narrow} mm라서 여유 ${DOORWAY_CLEARANCE} mm를 더하면 폭 ${raw.doorway_width_mm} mm 통로를 지나지 못합니다.`);
    }
  }

  // 7. Whatever the customer left open or did not mention
  for (const [field, info] of Object.entries(open)) {
    if (questions.some((q) => q.fields.includes(field))) continue;
    ask(openQuestion(field, info));
  }
  const openInner = INNER.some((k) => k in open);
  if (known < 3 && !raw.capacity_l && !openInner) ask(sizeQuestion(raw, spec, derived));
  if (temp === undefined && !('max_temp_c' in open)) {
    ask({ id: 'max_temp_c', fields: ['max_temp_c'], reason: 'missing', en: 'What is the highest temperature the oven has to reach?', ko: '최고 사용 온도는 몇 도입니까?' });
  }
  const sizeKnown = known === 3 || raw.capacity_l;
  // Whether there is one door or two depends on the width, so the hinge is asked once the width is known.
  const doorKnown = raw.door || raw.inner_width_mm || sizeKnown;
  if (spec.door === 'single' && doorKnown && !spec.hinge_side && !questions.some((q) => q.fields.includes('hinge_side'))) ask(hingeQuestion('missing'));
  if (sizeKnown && !doubts.length && derived.power === '380v_3ph' && !raw.site_power && !('site_power' in open)) {
    ask({
      id: 'site_power', fields: ['site_power'], reason: 'missing',
      en: `This oven needs a 380 V three-phase supply (${derived.heaterKw} kW). Is there one at the site?`,
      ko: `이 크기는 3상 380V 전원이 필요합니다(${derived.heaterKw} kW). 현장에 있습니까?`,
      answers: [
        { en: 'Yes, 380 V three-phase', ko: '3상 380V 있음', patch: { site_power: '380v_3ph' } },
        { en: 'No, only 220 V', ko: '단상 220V만 있음', patch: { site_power: '220v_1ph' } },
      ],
    });
  }

  const rank = { conflict: 0, unit: 0, unclear: 1, missing: 2 };
  questions.sort((a, b) => rank[a.reason] - rank[b.reason]);

  spec.site_power = raw.site_power ?? null;
  spec.doorway_width_mm = raw.doorway_width_mm ?? null;
  for (const key of OUTER) spec[key] = raw[key] ?? null;
  const settled = (field) => !questions.some((q) => q.fields.includes(field));
  return {
    raw, open, spec, derived, questions, corrections, blockers, readings,
    confirmed: { size: Boolean(sizeKnown) && INNER.every(settled), temperature: temp !== undefined && settled('max_temp_c') },
    ready: !questions.length && !blockers.length,
  };
}

const round = (n) => Math.round(n);

/** The hinge side is never chosen here. It is stated, follows from the handle, or is asked. */
function resolveHinge(raw, open, spec, { ask, correct, readings }) {
  spec.hinge_side = null;
  spec.handle_side = null;
  if (spec.door === 'double') {
    spec.hinge_side = 'both';
    if (raw.hinge_side || raw.handle_side) {
      correct('hinge_side', 'A double door has a hinge on each side and the handles in the middle, so the stated side was not used.',
        '양문은 경첩이 양쪽에, 손잡이가 가운데에 있어 말씀하신 방향은 쓰지 않았습니다.');
    }
    return;
  }
  if (raw.hinge_side && raw.handle_side && raw.hinge_side === raw.handle_side) {
    const side = raw.hinge_side;
    ask({
      ...hingeQuestion('conflict'),
      en: `The hinge and the handle are both on the ${side}. On a single door they are on opposite sides. Where should the hinge be, seen from the front?`,
      ko: `경첩과 손잡이가 모두 ${SIDE_KO[side]}으로 적혀 있습니다. 단문은 서로 반대쪽이어야 합니다. 정면에서 볼 때 경첩은 어느 쪽입니까?`,
    });
    return;
  }
  if (raw.hinge_side) {
    spec.hinge_side = raw.hinge_side;
  } else if (raw.handle_side) {
    spec.hinge_side = OTHER[raw.handle_side];
    readings.push({
      field: 'hinge_side',
      en: `The handle is on the ${raw.handle_side}, so the hinge is on the ${spec.hinge_side}.`,
      ko: `손잡이가 ${SIDE_KO[raw.handle_side]}이므로 경첩은 ${SIDE_KO[spec.hinge_side]}입니다.`,
    });
  }
  if (spec.hinge_side) spec.handle_side = OTHER[spec.hinge_side];
}

function hingeQuestion(reason) {
  return {
    id: 'hinge_side', fields: ['hinge_side', 'handle_side'], reason,
    en: 'On which side is the hinge, seen from the front? The handle goes on the other side.',
    ko: '정면에서 볼 때 경첩은 왼쪽과 오른쪽 중 어느 쪽입니까? 손잡이는 반대쪽에 달립니다.',
    answers: [
      { en: 'Hinge on the left', ko: '경첩 왼쪽', patch: { hinge_side: 'left' }, drop: ['handle_side'] },
      { en: 'Hinge on the right', ko: '경첩 오른쪽', patch: { hinge_side: 'right' }, drop: ['handle_side'] },
    ],
  };
}

function openQuestion(field, info = {}) {
  if (field === 'hinge_side' || field === 'handle_side') {
    const base = hingeQuestion('unclear');
    if (info.reason === 'undecided') return base;
    return {
      ...base,
      en: `The message does not settle the hinge side${quoteList(info.quotes, 'en')}. ${base.en}`,
      ko: `말씀하신 내용만으로는 경첩 위치를 정할 수 없습니다${quoteList(info.quotes, 'ko')}. ${base.ko}`,
    };
  }
  const f = FIELD[field];
  const answers = (info.candidates ?? []).map((v) => {
    const label = `${v}${f.unit ? ` ${f.unit}` : ''}`;
    return { en: label, ko: label, patch: { [field]: v } };
  });
  const two = info.reason === 'two_values';
  return {
    id: field, fields: [field], reason: two ? 'conflict' : 'unclear', answers,
    en: two ? `The message gives different values for the ${f.label.toLowerCase()}${quoteList(info.quotes, 'en')}. Which one is right?`
      : `What should the ${f.label.toLowerCase()} be?${quoteList(info.quotes, 'en')}`,
    ko: two ? `${f.ko} 값이 서로 다르게 적혀 있습니다${quoteList(info.quotes, 'ko')}. 어느 값이 맞습니까?`
      : `${f.ko} 값을 알려 주시겠습니까?${quoteList(info.quotes, 'ko')}`,
  };
}

/** Stated sizes that point to a wrong unit, each with the value that was probably meant. */
function findUnitDoubts(raw) {
  const out = [];
  const [lo, hi] = PLAUSIBLE_SIZE;
  for (const field of [...INNER, ...OUTER, 'doorway_width_mm']) {
    const v = raw[field];
    if (v === undefined) continue;
    // Read as centimetres, then as metres. Too large a number was probably millimetres.
    if (v < lo) out.push({ field, value: v, likely: [v * 10, v * 1000].map(round).find((x) => x >= lo && x <= hi) ?? null });
    else if (v > hi) out.push({ field, value: v, likely: round(v / 10) });
  }
  if (!out.length) {
    const sizes = INNER.filter((k) => raw[k] !== undefined).map((k) => ({ field: k, value: raw[k] })).sort((a, b) => a.value - b.value);
    const [small, big] = [sizes[0], sizes.at(-1)];
    if (sizes.length > 1 && big.value / small.value > PLAUSIBLE_RATIO && small.value * 10 <= SIZE_LIMITS[small.field][1]) {
      out.push({ field: small.field, value: small.value, likely: small.value * 10 });
    }
  }
  return out;
}

function unitQuestion(raw, doubts) {
  const fields = doubts.map((d) => d.field);
  const patch = doubts.every((d) => d.likely) ? Object.fromEntries(doubts.map((d) => [d.field, d.likely])) : null;
  const list = (lang) => doubts.map((d) => `${lang === 'ko' ? FIELD[d.field].ko : FIELD[d.field].label.toLowerCase()} ${d.value} mm`).join(', ');
  const meant = patch ? doubts.map((d) => d.likely).join(' × ') : null;
  return {
    id: 'unit', fields, reason: 'unit',
    en: `Please check the unit: ${list('en')} cannot be right.${meant ? ` Did you mean ${meant} mm?` : ' What are the sizes in millimetres?'}`,
    ko: `단위를 확인해 주세요. ${list('ko')}는 맞지 않아 보입니다.${meant ? ` ${meant} mm를 말씀하신 것입니까?` : ' 치수를 mm로 알려 주시겠습니까?'}`,
    answers: patch ? [{ en: `Yes, ${meant} mm`, ko: `네, ${meant} mm`, patch }] : [],
  };
}

function sizeQuestion(raw, spec, derived) {
  const missing = INNER.map((k, i) => (raw[k] === undefined ? i : -1)).filter((i) => i >= 0);
  const all = missing.length === 3;
  const fit = largestInside(raw, spec, derived, missing);
  return {
    id: 'size', fields: missing.map((i) => INNER[i]), reason: 'missing',
    en: all ? 'What inside size do you need (width × depth × height), or what volume?' : `What is the inside ${missing.map((i) => AXIS_EN[i]).join(' and ')}?`,
    ko: all ? '필요한 내부 치수(폭×깊이×높이) 또는 용량을 알려 주시겠습니까?'
      : `내부 ${missing.map((i, n) => AXIS_KO[i] + (n < missing.length - 1 ? (i === 0 ? '과 ' : '와 ') : i === 0 ? '은' : '는')).join('')} 얼마입니까?`,
    answers: fit ? [{ en: `Largest that fits: ${fit.en}`, ko: `들어가는 최대 크기: ${fit.ko}`, patch: fit.patch }] : [],
  };
}

/** The largest inside size on the given axes that still respects the outside limit. */
function largestInside(raw, spec, derived, axes) {
  const patch = {};
  for (const i of axes) {
    const limit = raw[OUTER[i]];
    if (!limit) continue;
    const walls = derived.outer[AXIS[i]] - spec[INNER[i]];
    const best = Math.min(Math.floor((limit - walls) / SIZE_STEP) * SIZE_STEP, SIZE_LIMITS[INNER[i]][1]);
    if (best < SIZE_LIMITS[INNER[i]][0]) return null;
    patch[INNER[i]] = best;
  }
  const used = axes.filter((i) => patch[INNER[i]]);
  if (!used.length) return null;
  return {
    patch,
    en: used.map((i) => `${AXIS_EN[i]} ${patch[INNER[i]]}`).join(', ') + ' mm',
    ko: used.map((i) => `${AXIS_KO[i]} ${patch[INNER[i]]}`).join(', ') + ' mm',
  };
}

function checkOutside(raw, spec, derived, known, ask) {
  const over = [0, 1, 2].filter((i) => raw[OUTER[i]] && raw[OUTER[i]] < derived.outer[AXIS[i]] && raw[OUTER[i]] >= PLAUSIBLE_SIZE[0]);
  if (!over.length) return;
  const fit = largestInside(raw, spec, derived, over);
  const line = (lang) => over.map((i) => {
    const [limit, inner, outer] = [raw[OUTER[i]], spec[INNER[i]], derived.outer[AXIS[i]]];
    return lang === 'ko' ? `${AXIS_KO[i]}: 내부 ${inner} mm이면 외형 ${outer} mm인데 한도는 ${limit} mm`
      : `${AXIS_EN[i]}: ${inner} mm inside needs ${outer} mm outside, the limit is ${limit} mm`;
  }).join('; ');
  ask({
    id: 'outside', fields: over.flatMap((i) => [INNER[i], OUTER[i]]), reason: 'conflict',
    en: `The inside and outside sizes do not go together (${line('en')}). Which one can change?`,
    ko: `내부 치수와 외형 치수가 맞지 않습니다(${line('ko')}). 어느 쪽을 바꿀 수 있습니까?`,
    answers: [
      ...(fit ? [{ en: `Smaller inside: ${fit.en}`, ko: `내부를 줄임: ${fit.ko}`, patch: known === 3 ? fit.patch : { ...Object.fromEntries(INNER.map((k) => [k, spec[k]])), ...fit.patch }, drop: ['capacity_l'] }] : []),
      { en: 'The outside limit can go', ko: '외형 한도 없음', drop: over.map((i) => OUTER[i]) },
    ],
  });
}

/**
 * Fill the dimensions the customer left out. With a volume, the result matches that
 * volume: a side that would leave the standard range is held at the limit and the
 * others make up for it.
 */
function fillSize(asked, capacityL) {
  const limits = INNER.map((k) => SIZE_LIMITS[k]);
  const size = asked.slice();
  const openSides = () => size.flatMap((v, i) => (v === undefined ? [i] : []));

  if (!capacityL && openSides().length > 0 && openSides().length < 3) {
    // No volume: scale from the dimensions we do know.
    const ratios = asked.flatMap((v, i) => (v === undefined ? [] : [v / PROPORTION[i]]));
    const k = ratios.reduce((s, r) => s + r, 0) / ratios.length;
    return asked.map((v, i) => v ?? clamp(toStep(k * PROPORTION[i]), ...limits[i]));
  }

  const volume = (capacityL ?? ASSUMED.capacity_l) * 1e6;
  while (openSides().length) {
    const todo = openSides();
    const fixed = size.reduce((p, v, i) => p * (v ?? PROPORTION[i]), 1);
    const k = (volume / fixed) ** (1 / todo.length);
    const outside = todo.filter((i) => k * PROPORTION[i] < limits[i][0] || k * PROPORTION[i] > limits[i][1]);
    for (const i of outside.length ? outside : todo) size[i] = clamp(toStep(k * PROPORTION[i]), ...limits[i]);
  }
  return size;
}

function derive(spec, tempClass) {
  const { inner_width_mm: w, inner_depth_mm: d, inner_height_mm: h } = spec;
  const wall = tempClass.insulation;
  const legs = spec.casters ? BUILD.casters : BUILD.feet;
  const outer = {
    w: w + 2 * wall,
    d: BUILD.doorThickness + d + BUILD.rearDuct + wall,
    h: legs + h + 2 * wall + BUILD.controlPanel,
  };
  const volumeL = (w * d * h) / 1e6;
  const kw = heaterKw(volumeL, tempClass.max);
  const leaves = spec.door === 'double' ? 2 : 1;
  const area = (2 * (outer.w * outer.d + outer.w * outer.h + outer.d * outer.h)) / 1e6;
  return {
    wall,
    legs,
    outer,
    volumeL,
    heaterKw: kw,
    power: kw > SINGLE_PHASE_LIMIT_KW ? '380v_3ph' : '220v_1ph',
    leaves,
    leafWidth: outer.w / leaves,
    weightKg: Math.round((30 + area * 24 + volumeL * 0.08) / 5) * 5,
  };
}

/** What the customer said, field by field, that differs between two states. */
export function diffStated(before, after) {
  return FIELDS.filter((f) => before[f.key] !== after[f.key]).map((f) => ({ key: f.key, before: before[f.key], after: after[f.key] }));
}
