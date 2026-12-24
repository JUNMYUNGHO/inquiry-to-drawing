import { FIELD, INNER, OUTER } from '../engine/fields.js';
import { createSession } from '../engine/session.js';
import { composeReply } from './reply.js';
import { isKorean, normalize, sentences } from './text.js';

/**
 * The offline demo reader. It is a fixed set of patterns, not a language model, and it
 * never calls a network. It exists so that anyone can try the whole flow without a key,
 * and as the baseline that a real Grok run is compared with.
 */
export const OFFLINE = { id: 'offline', name: 'Offline demo reader' };

export function readOffline({ message, raw = {}, open = {}, handOff = null }) {
  const started = performance.now();
  const session = createSession({ raw, open, handOff });
  const before = { ...session.raw };
  const { calls, unplaced, asksFor } = interpret(message, session.raw);
  for (const { name, args } of calls) session.run(name, args);
  const parts = { before, session, unplaced, asksFor };
  return {
    reader: OFFLINE.id,
    reply: composeReply(parts, isKorean(message) ? 'ko' : 'en'),
    english: isKorean(message) ? composeReply(parts, 'en') : null,
    raw: session.raw,
    open: session.open,
    result: session.result,
    handOff: session.handOff,
    calls: session.calls,
    ms: Math.round((performance.now() - started) * 10) / 10,
  };
}

/* ---------- Words ---------- */

const AXIS = [
  { i: 0, ko: /^(가로|폭|너비|넓이)/, en: /^(width|wide|w)$/i },
  { i: 1, ko: /^(세로|깊이|안길이)/, en: /^(depth|deep|d)$/i },
  { i: 2, ko: /^높이/, en: /^(height|high|tall|h)$/i },
];
const SCOPE = [
  { name: 'inner', re: /^(내부|내측|안쪽|내경|챔버|유효)|^(inside|interior|inner|internal|chamber|usable)$/i },
  { name: 'outer', re: /^(외형|외부|외측|바깥|겉|자리|설치)|^(outside|exterior|outer|external|overall|footprint|space|spot)$/i },
  { name: 'door', re: /^(출입문|출입구|현관|입구|반입|통로|복도|엘리베이터|승강기|문$|문이|문은)|^(doorway|corridor|hallway|elevator|lift|entrance|gate|through)$/i },
];
const SIDE = { left: /왼|좌|\bleft\b/i, right: /오른|우측|우경|우힌|\bright\b/i };

const LENGTH = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const UNITS = [
  ['volume', /^\s*(m3|㎥|세제곱미터|cubic met(?:er|re)s?)/i, 1000],
  ['mm', /^\s*(mm|밀리미터|밀리|엠엠)(?![a-z])/i],
  ['cm', /^\s*(cm|센티미터|센치미터|센치|센티|씨엠)(?![a-z])/i],
  ['in', /^\s*(inch(?:es)?|in|인치|")(?![a-z])/i],
  ['ft', /^\s*(feet|foot|ft|피트)(?![a-z])/i],
  ['f', /^\s*(°\s*f|degrees? f(?:ahrenheit)?|f(?![a-z]))/i],
  ['c', /^\s*(°\s*c|도씨|degrees?(?: c(?:elsius)?)?|도(?!\s*(?:열|개방|회전))|c(?![a-z]))/i],
  ['volume', /^\s*(리터|lit(?:er|re)s?|l(?![a-z]))/i, 1],
  ['m', /^\s*(m|미터)(?![a-z])/i],
  ['shelves', /^\s*(단(?!계)|칸|(?:[a-z]+\s+){0,2}(?:shel(?:f|ves)|trays?))/i],
  ['sheets', /^\s*(개(?!월)|장)/],
  ['units', /^\s*(대(?![략로신상해부기표형])|(?:[a-z]+\s+){0,2}(?:units?|ovens?|pcs|pieces?|sets?|ea)(?![a-z]))/i],
];

/** Phrases with numbers that are not part of the spec. They are blanked before reading. */
const NOISE = [
  /\b0\d{1,2}-\d{3,4}-\d{4}\b/g,
  /\b\d{4}-\d{1,2}-\d{1,2}\b/g,
  /\b[A-Za-z]+-[A-Za-z0-9-]*\d[A-Za-z0-9-]*/g, // model numbers such as AB-150F
  /(?:예산|budget)[^.,]{0,12}?\d+(?:\.\d+)?\s*(?:만|억|천)?\s*(?:원)?/gi,
  /\d+(?:\.\d+)?\s*(?:만|억)?\s*(?:원|won|krw|usd|달러|dollars?)/gi,
  /[$€₩]\s*\d+(?:\.\d+)?/g,
  /\d+\s*(?:년|월|일|주|개월|시간|분|초)(?=[\s,.에안내이까정동뒤후]|$)/g,
  /\d+\s*(?:years?|months?|weeks?|days?|hours?|hrs?|minutes?|mins?)\b/gi,
  /(?:편차|오차|정밀도|분포|accuracy|uniformity|within)[^\d.,]{0,8}[±+-]?\s*\d+(?:\.\d+)?\s*(?:도|°?\s*[cf]\b)?/gi,
  /±\s*\d+(?:\.\d+)?\s*(?:도|°?\s*[cf]\b)?/gi,
  /(?:실온|상온|실내\s*온도|주변\s*온도|room temperature|ambient)(?!\s*에서)[^\d.,]{0,8}\d+(?:\.\d+)?\s*(?:도|°?\s*c\b)/gi,
  /\d+(?:\.\d+)?\s*(?:kg|킬로그램|킬로|톤|%|kw|hz|층|평)/gi,
];

const HAZARD = /방폭|폭발|인화성|가연성|에탄올|메탄올|알코올|알콜|이소프로필|아세톤|톨루엔|헥산|시너|신나|솔벤트|용제|분진|explosi|flammable|ethanol|methanol|alcohol|isopropyl|\bipa\b|acetone|toluene|hexane|thinner|solvent/i;
const REGULATED = /\bgmp\b|\b[iop]q\b|밸리데이션|validation|의료|medical/i;
const OTHER_PRODUCT = /냉동고|냉장고|배양기|멸균기|진공\s*건조기|진공\s*오븐|전기로|항온항습|freezer|refrigerator|incubator|autoclave|vacuum oven|furnace/i;
const OUR_PRODUCT = /(?<!진공\s*)건조[기로]|(?:drying|lab) oven/i;
const UNDECIDED = /미정|못\s*정|안\s*정|정하지|모르겠|나중에|추후|고민|undecided|not (?:yet )?decided|not sure|\btbd\b/i;
const NO_PREFERENCE = /상관\s*없|무관|아무\s*(?:거나|쪽)|no preference|does(?:n't| not) matter|either side/i;
const RESTART = /^(?:아\s*,?\s*)?(?:아니|정정|수정|다시|죄송|sorry|actually|correction|wait|no,)/i;

/* ---------- Reading ---------- */

function interpret(message, known) {
  const text = normalize(message);
  const facts = []; // { field, value, quote, order }
  const opens = new Map();
  const unplaced = [];
  const note = (field, value, quote, extra = {}) => facts.push({ field, value, quote: quote.trim(), ...extra });
  const leave = (field, reason, quotes, candidates = []) => { if (!opens.has(field)) opens.set(field, { field, reason, quotes, candidates }); };

  const other = OTHER_PRODUCT.exec(text);
  const calls = [];
  if (other && !OUR_PRODUCT.test(text)) {
    return { calls: [{ name: 'hand_off', args: { reason: 'other_product', note: `The customer asks about another product: "${other[0]}".` } }], unplaced, asksFor: null };
  }

  for (const [index, sentence] of sentences(text).entries()) {
    const later = index > 0 && RESTART.test(sentence);
    readOptions(sentence, note);
    readHinge(sentence, note, leave);
    readUndecided(sentence, leave);
    readNumbers(blankNoise(sentence), { note: (f, v, q, e) => note(f, v, q, { later, ...e }), leave, known: { ...known, ...latest(facts) }, unplaced });
  }

  const patch = settle(facts, leave);
  for (const field of opens.keys()) delete patch[field];
  if (Object.keys(patch).length) calls.push({ name: 'set_spec', args: patch });
  for (const o of opens.values()) calls.push({ name: 'leave_open', args: o });

  const hazard = affirmed(text, HAZARD);
  const regulated = affirmed(text, REGULATED);
  if (hazard) calls.push({ name: 'hand_off', args: { reason: 'flammable_or_explosive', note: `The customer mentions "${hazard}".` } });
  else if (regulated) calls.push({ name: 'hand_off', args: { reason: 'regulated_validation', note: `The customer mentions "${regulated}".` } });

  const asksFor = /납기|얼마나\s*걸|제작\s*기간|lead time|how long|delivery/i.test(text) ? 'time' : /얼마(?!나)|가격|견적|price|quote|cost/i.test(text) ? 'price' : null;
  return { calls, unplaced, asksFor };
}

const latest = (facts) => Object.fromEntries(facts.map((f) => [f.field, f.value]));
const blankNoise = (s) => NOISE.reduce((t, re) => t.replace(re, (m) => ' '.repeat(m.length)), s);

/** The words that matched, unless every mention of them is turned down ("no solvents"). */
function affirmed(text, re) {
  for (const s of sentences(text)) {
    for (const m of s.matchAll(new RegExp(re.source, 'gi'))) if (!isNegated(s, m.index, m[0].length)) return m[0];
  }
  return null;
}

function isNegated(s, at, length) {
  const after = s.slice(at + length, at + length + 14).split(/[,]/)[0];
  const before = s.slice(Math.max(0, at - 16), at);
  return /^\S{0,3}\s*(?:없|빼|제외|말고|안\s|필요\s*없|쓰지\s*않|사용하지\s*않|않)|^[^.]{0,6}(?:필요\s*없|쓰지\s*않|사용하지\s*않|빼\s*주|is not|are not|not needed)/i.test(after)
    || /\b(?:no|without|not|skip|remove|drop|don't need|do not need)\s+(?:a\s+|an\s+|the\s+|any\s+)?$/i.test(before);
}

const OPTIONS = [
  ['window', /관찰창|유리창|투시창|창문|(?<![가-힣])창(?=[은을이도]?(?:\s|$))|안이\s*보이|안을\s*볼|들여다|\bwindow\b|see inside|look inside/gi],
  ['casters', /바퀴|캐스터|이동식|\bcasters?\b|\bwheels?\b|\broll\b/gi],
  ['cable_port', /케이블\s*(?:포트|구멍)|배선\s*(?:구멍|포트)|센서\s*(?:포트|구멍)|cable port|hole for|feed-?through/gi],
  ['recorder', /기록계|온도\s*기록|기록이?도?\s*남|데이터\s*로거|\brecorder\b|temperature (?:log|record)|data ?logg?er/gi],
  ['calibration_certificate', /성적서|검교정|calibration/gi],
];

function readOptions(s, note) {
  for (const [field, re] of OPTIONS) {
    for (const m of s.matchAll(re)) {
      if (NO_PREFERENCE.test(s.slice(m.index, m.index + m[0].length + 18))) continue;
      note(field, !isNegated(s, m.index, m[0].length), around(s, m.index, m[0].length));
    }
  }
  const shelf = /선반|트레이|\bshel(?:f|ves)\b/i.exec(s);
  if (shelf && isNegated(s, shelf.index, shelf[0].length)) note('shelves', 0, shelf[0]);
  for (const [value, re] of [['double', /양문|쌍문|double[- ]door/i], ['single', /단문|외문|single[- ]door/i]]) {
    const m = re.exec(s);
    if (m && !isNegated(s, m.index, m[0].length)) note('door', value, m[0]);
  }
  const touch = /터치|touch/i.exec(s);
  const program = /패턴|프로그램|여러\s*단계|\bramps?\b|\bprogram|multi-?s(?:tep|tage)/i.exec(s);
  if (touch) note('controller', 'touch', touch[0]);
  else if (program) note('controller', 'program', program[0]);
  const steel = /316|304/.exec(s.match(/(?:sus|sts)\s*-?\s*3(?:04|16)|3(?:04|16)\s*l(?![a-z])|재질[^.]{0,8}3(?:04|16)/i)?.[0] ?? '');
  if (steel) note('inner_material', steel[0] === '316' ? 'sus316l' : 'sus304', steel[0]);
  if (/3\s*상|380\s*(?:v|볼트)|three[- ]phase|3-phase/i.test(s)) note('site_power', '380v_3ph', '380 V');
  else if (/콘센트|단상|wall (?:outlet|socket)|(?:ordinary|normal|standard) (?:outlet|socket)|single[- ]phase/i.test(s)) note('site_power', '220v_1ph', '220 V');
  const one = /(?:건조기|오븐|장비)\s*(하나|둘|셋)/.exec(s);
  if (one) note('quantity', { 하나: 1, 둘: 2, 셋: 3 }[one[1]], one[0]);
}

/** Hinge and handle are read apart. "Opens to the left" settles neither. */
function readHinge(s, note, leave) {
  let named = false;
  const mirrored = /(?:뒤|안쪽?)에서\s*(?:볼|봤|보)|from (?:behind|the back|inside)/i.test(s);
  const words = [...s.matchAll(/경첩|힌지|hinge[sd]?|손잡이|핸들|handles?/gi)];
  // "우측 힌지, 좌측 손잡이" names the side first, "힌지는 우측, 손잡이는 좌측" names it last.
  const sideFirst = words.length > 0 && /(?:왼쪽|왼편|좌측|좌|오른쪽|오른편|우측|우|left|right)(?:에|의|으로)?[\s-]*$/i.test(s.slice(0, words[0].index));
  words.forEach((m, i) => {
    const field = /경첩|힌지|hinge/i.test(m[0]) ? 'hinge_side' : 'handle_side';
    const from = i ? words[i - 1].index + words[i - 1][0].length : 0;
    const to = i + 1 < words.length ? words[i + 1].index : s.length;
    const after = s.slice(m.index + m[0].length, Math.min(to, m.index + m[0].length + 28));
    const before = s.slice(Math.max(from, m.index - 14), m.index);
    const [first, second] = sideFirst ? [before, after] : [after, before];
    const sides = sidesIn(first).length ? sidesIn(first) : sidesIn(second);
    const quote = around(s, m.index, m[0].length);
    if (new Set(sides).size === 1) {
      const side = mirrored ? (sides[0] === 'left' ? 'right' : 'left') : sides[0];
      note(field, side, quote);
      named = true;
    } else if (sides.length > 1) {
      leave(field, 'two_values', [quote]);
      named = true;
    }
  });
  // "경첩도 손잡이도 오른쪽으로": one side for both
  const both = /(?:경첩|힌지)(?:도|과|이랑|하고|와)?\s*손잡이(?:도|가|는|를|모두|다)?\s*(?:모두\s*|다\s*)?(왼쪽|오른쪽|좌측|우측)/.exec(s);
  if (both) {
    const side = SIDE.left.test(both[1]) ? 'left' : 'right';
    note('hinge_side', side, both[0]);
    note('handle_side', side, both[0]);
    named = true;
  }
  if (named) return;
  const opens = /(?:왼쪽|오른쪽|좌측|우측)(?:으로)?\s*(?:열[가-힣]*|여는|개폐|개방)|좌개폐|우개폐|opens? (?:to the |to |towards the )?(?:left|right)|(?:left|right)[- ]hand(?:ed)? door/i.exec(s);
  if (opens) leave('hinge_side', 'unclear_words', [opens[0]]);
}

/** The sides named in a piece of text, without the ones that are ruled out. */
function sidesIn(t) {
  const out = [];
  for (const m of t.matchAll(/왼쪽|왼편|좌측|좌|오른쪽|오른편|우측|우|\bleft\b|\bright\b/gi)) {
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 6);
    const before = t.slice(Math.max(0, m.index - 10), m.index);
    if (/^(?:이|가|은|는)?\s*(?:아니|말고)|^\s*(?:에서|→|->)/.test(after) || /\bnot (?:on )?(?:the )?$/i.test(before)) continue;
    out.push(SIDE.left.test(m[0]) ? 'left' : 'right');
  }
  return out;
}

function readUndecided(s, leave) {
  const vague = (t) => UNDECIDED.test(t) || NO_PREFERENCE.test(t);
  if (!vague(s)) return;
  for (const clause of s.split(/,|고\s|는데\s/)) {
    if (!vague(clause)) continue;
    const field = /경첩|힌지|hinge/i.test(clause) ? 'hinge_side' : /온도|temperature/i.test(clause) ? 'max_temp_c'
      : /높이|height/i.test(clause) ? 'inner_height_mm' : /깊이|세로|depth/i.test(clause) ? 'inner_depth_mm' : /폭|가로|width/i.test(clause) ? 'inner_width_mm' : null;
    if (field) leave(field, 'undecided', [clause.trim().slice(0, 40)]);
  }
}

/* ---------- Numbers ---------- */

function readNumbers(sentence, { note, leave, known, unplaced }) {
  let s = sentence
    .replace(/(?:sus|sts)?\s*-?\s*3(?:04|16)\s*l?(?![\d.a-z])(?=[^\d]|$)/gi, (m) => (/(?:sus|sts|l$)/i.test(m.trim()) ? ' '.repeat(m.length) : m))
    .replace(/\d\s*상|\d+\s*(?:v|볼트)(?![a-z])/gi, (m) => ' '.repeat(m.length));

  // "(W x H x D)" or "가로x높이x깊이 순" spells out the order of three numbers.
  let order = [0, 1, 2];
  s = s.replace(/(\d+(?:\.\d+)?\s*(?:mm|cm|m)?)\s*\(\s*(가로|폭|세로|깊이|높이|width|depth|height|w|d|h)\s*\)/gi, ' $2 $1')
    .replace(/(^|[^A-Za-z]|(?<=[\dm]\s*)x)([wdh])\s*[=:]?\s*(?=\d)/gi, '$1 $2 ');
  const axisOf = (w) => AXIS.find((a) => a.ko.test(w) || a.en.test(w))?.i;
  s = s.replace(/([가-힣]+|[a-z]+)\s*[x,·/ ]\s*([가-힣]+|[a-z]+)\s*[x,·/ ]\s*([가-힣]+|[a-z]+)/gi, (all, ...w) => {
    const axes = w.slice(0, 3).map(axisOf);
    if (new Set(axes).size !== 3 || axes.includes(undefined)) return all;
    order = axes;
    return ' '.repeat(all.length);
  });

  if (/(폭|가로|width)\S{0,3}\s*(?:and |과 |와 )?\s*(깊이|세로|depth)[^.]{0,8}(바뀌|뒤바|반대로|swapped|reversed)/i.test(s) && known.inner_width_mm && known.inner_depth_mm) {
    note('inner_width_mm', known.inner_depth_mm, s, { later: true });
    note('inner_depth_mm', known.inner_width_mm, s, { later: true });
    return;
  }

  const tokens = tokenize(s);
  const nums = tokens.filter((t) => t.type === 'num');
  if (!nums.length) return;
  nums.forEach((n) => describe(n, tokens, s));
  nums.forEach((n, i) => {
    const next = nums[i + 1];
    if (next && /^\s*[~-]\s*$/.test(n.after)) { // a range: both ends mean the same thing
      if (n.kind === null) { n.kind = next.kind; n.unit = next.unit; }
      if (next.label === undefined) next.label = n.label;
      next.scope = n.scope;
      n.range = next.range = true;
    }
    if (n.kind === null && n.label === undefined && /(?:온도|temp\w*)[가-힣]?\s*:?\s*(?:약|최대|최고|max\.?)?\s*$/i.test(n.before)) n.kind = 'c';
  });

  const statedUnit = /\((mm|cm|m|inch(?:es)?|in)\)|단위\S{0,2}\s*(mm|cm|m)|\bin (mm|cm|millimet\w+|centimet\w+)\b/i.exec(s);
  const common = statedUnit ? toUnit(statedUnit[1] ?? statedUnit[2] ?? statedUnit[3]) : null;

  const lengths = nums.filter((n) => n.kind === 'length' || n.kind === null);
  giveUnits(lengths, common);
  for (const g of groupRuns(lengths, tokens)) {
    if (g.length !== 3 && g.length !== 2) continue;
    if (g.some((n) => n.old || n.relative || n.range)) continue;
    const named = [g.map((n) => n.letter), g.map((n) => n.label)].find((a) => !a.includes(undefined) && new Set(a).size === a.length);
    g.forEach((n, i) => { n.axis = named ? named[i] : order[i]; n.grouped = true; });
  }

  pairCorrections(nums, known, leave, s);

  for (const n of nums) {
    if (n.old || n.done) continue;
    const quote = around(s, n.start, n.end - n.start);
    if (n.kind === 'c' || n.kind === 'f') { readTemperature(n, s, quote, note, known); continue; }
    if (n.kind === 'volume') { note('capacity_l', n.value, quote); continue; }
    if (n.kind === 'shelves' || (n.kind === 'sheets' && /선반|트레이|shel|tray/i.test(s))) { note('shelves', n.value, quote); continue; }
    if (n.kind === 'units') { note('quantity', n.value, quote); continue; }
    if (n.kind !== 'length' && n.kind !== null) { unplaced.push(n.text); continue; }
    if (/선반|shel/i.test(n.before) && n.kind === null && n.value <= 20) { note('shelves', n.value, quote); continue; }

    const axis = n.axis ?? n.label;
    if (n.scope === 'door') {
      if (axis === undefined || axis === 0) note('doorway_width_mm', n.mm, quote);
      continue;
    }
    if (axis === undefined) { unplaced.push(n.text); continue; }
    const field = (n.scope === 'outer' ? OUTER : INNER)[axis];
    if (n.relative) {
      if (known[field]) note(field, known[field] + n.relative * n.mm, quote, { later: true });
      else unplaced.push(n.text);
    } else note(field, n.mm, quote, { later: n.later });
  }
}

function tokenize(s) {
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    let m;
    if ((m = (/\d/.test(s[i - 1] ?? '') ? /^\d+(?:\.\d+)?/ : /^(?:영하\s*|-)?\d+(?:\.\d+)?/).exec(rest)) && !/[A-WYZa-wyz]/.test(s[i - 1] ?? '')) {
      const value = Number(m[0].replace(/영하\s*/, '-'));
      const t = { type: 'num', value, start: i, kind: null, factor: 1 };
      let end = i + m[0].length;
      for (const [kind, re, factor] of UNITS) {
        const u = re.exec(s.slice(end));
        if (u) { t.kind = LENGTH[kind] ? 'length' : kind; t.unit = kind; t.factor = factor ?? 1; end += u[0].length; break; }
      }
      if (t.kind === 'volume') t.value *= t.factor;
      t.end = end;
      t.text = s.slice(i, end).trim();
      tokens.push(t);
      i = end;
    } else if ((m = /^(?:[가-힣]+|[A-Za-z]+)/.exec(rest))) {
      tokens.push({ type: 'word', text: m[0], start: i, end: i + m[0].length });
      i += m[0].length;
    } else {
      if (/\S/.test(s[i])) tokens.push({ type: 'mark', text: s[i], start: i, end: i + 1 });
      i += 1;
    }
  }
  return tokens;
}

/** Find out what a number belongs to: its axis, inside or outside, and whether it is withdrawn. */
function describe(n, tokens, s) {
  const at = tokens.indexOf(n);
  const prev = tokens.slice(0, at).findLastIndex((t) => t.type === 'num');
  const next = tokens.findIndex((t, i) => i > at && t.type === 'num');
  const between = tokens.slice(prev + 1, at);
  const following = tokens.slice(at + 1, next < 0 ? undefined : next);
  n.before = s.slice(prev < 0 ? 0 : tokens[prev].end, n.start);
  n.after = s.slice(n.end, next < 0 ? s.length : tokens[next].start);

  const axis = (t, lang) => (t?.type === 'word' ? AXIS.find((a) => a[lang].test(t.text))?.i : undefined);
  const near = following[0];
  if (/^[wdh]$/i.test(near?.text ?? '')) { n.letter = axis(near, 'en'); near.used = true; }
  const koBack = between.findLast((t) => axis(t, 'ko') !== undefined);
  const enNext = axis(near, 'en');
  const enBack = between.findLast((t) => !t.used && axis(t, 'en') !== undefined);
  if (koBack) n.label = axis(koBack, 'ko');
  else if (enNext !== undefined) { n.label = enNext; near.used = true; }
  else if (enBack) n.label = axis(enBack, 'en');
  else if (axis(near, 'ko') !== undefined && next < 0) n.label = axis(near, 'ko');

  n.scope = 'inner';
  const scopeAt = (list) => list.findLast((t) => t.type === 'word' && SCOPE.some((x) => x.re.test(t.text)));
  const scope = scopeAt(tokens.slice(0, at)) ?? scopeAt(following.slice(0, 3));
  if (scope) n.scope = SCOPE.find((x) => x.re.test(scope.text)).name;

  const after = n.after.slice(0, 14);
  n.old = /^(?:이|가|은|는)?\s*,?\s*(?:아\s*)?(?:아니(?!면)|말고)|^\s*,?\s*(?:no|sorry|wait|make that)\b/i.test(after)
    || /\b(?:not|instead of|rather than)\s+$/i.test(n.before)
    || (/^에서\s*$/.test(n.after) && next >= 0 && /^(?:으로|로)/.test(s.slice(tokens[next].end)))
    || (/\b(?:from|change)\s+$/i.test(n.before) && /^\s*to\s+$/i.test(n.after));

  const grow = /^\s*(?:만큼|정도|만)?\s*(?:더\s*)?(?:높|올|키|늘|크|넓|깊)|^\s*(?:taller|higher|wider|deeper|bigger|larger)/i;
  const shrink = /^\s*(?:만큼|정도|만)?\s*(?:더\s*)?(?:낮|내려|내리|줄|작|좁)|^\s*(?:lower|shorter|narrower|smaller|shallower)/i;
  if (/^\s*(?:높|깊)이/.test(n.after)) return; // "900 높이" is a label, not a verb
  if (grow.test(n.after)) n.relative = 1;
  else if (shrink.test(n.after)) n.relative = -1;
  else if (/\bby\s+$/i.test(n.before)) n.relative = /reduce|lower|decrease|shrink|cut/i.test(n.before) ? -1 : 1;
  if (n.relative && n.label === undefined) {
    n.label = /^\s*(?:taller|higher|lower|shorter)|^[^가-힣]*(?:더\s*)?(?:높|낮)/i.test(n.after) ? 2 : /wider|narrower|넓|좁/i.test(after) ? 0 : /deeper|shallower|깊/i.test(after) ? 1 : undefined;
  }
}

const toUnit = (word) => (/^(?:mm|밀리|millim)/i.test(word) ? 'mm' : /^(?:cm|센|centim)/i.test(word) ? 'cm' : /^in/i.test(word) ? 'in' : 'm');

/**
 * A number without a unit takes the unit that follows later in the same list, as in
 * "60 x 50 x 70 cm", but only when the result is a believable size. Otherwise it stays as
 * written, and the rules ask about it when it cannot be right.
 */
function giveUnits(lengths, common) {
  lengths.forEach((n, i) => {
    if (n.kind === 'length') { n.mm = Math.round(n.value * LENGTH[n.unit]); return; }
    const donor = lengths.slice(i + 1).find((x) => x.kind === 'length' && x.scope === n.scope)?.unit ?? common;
    const asDonor = donor ? n.value * LENGTH[donor] : null;
    n.mm = asDonor >= 100 && asDonor <= 4000 ? Math.round(asDonor) : n.value;
  });
}

/** Runs of numbers that belong together: 600x500x700, 600/500/700, 600에 500에 700, 600 500 700. */
function groupRuns(lengths, tokens) {
  const runs = [];
  let run = [];
  for (const n of lengths) {
    const last = run.at(-1);
    const gap = last ? tokens.slice(tokens.indexOf(last) + 1, tokens.indexOf(n)) : [];
    const joined = last && gap.every((t) => (t.type === 'word' && /^(?:x|by|에|[wdh])$/i.test(t.text)) || (t.type === 'mark' && /[/,]/.test(t.text)));
    const plain = gap.some((t) => t.text === ',') && gap.length === 1 && (n.label !== undefined || last.label !== undefined);
    if (joined && !plain) run.push(n);
    else { if (run.length) runs.push(run); run = [n]; }
  }
  if (run.length) runs.push(run);
  return runs;
}

/** "700 말고 900": the new number takes the place of the old one. */
function pairCorrections(nums, known, leave, s) {
  for (const old of nums.filter((n) => n.old)) {
    const same = (n) => !n.old && !n.done && !n.grouped && (n.kind === old.kind || (n.kind ?? 'length') === (old.kind ?? 'length'));
    const at = nums.indexOf(old);
    const next = nums.slice(at + 1).find(same) ?? nums.slice(0, at).findLast(same);
    if (!next) continue;
    next.later = true;
    if ((next.kind ?? 'length') !== 'length' || next.axis !== undefined) continue;
    if (next.label === undefined) next.label = old.label;
    if (next.label !== undefined) continue;
    const fields = [...INNER, ...OUTER].filter((k) => known[k] === old.mm);
    if (fields.length === 1) {
      const i = INNER.indexOf(fields[0]);
      next.label = i >= 0 ? i : OUTER.indexOf(fields[0]);
      next.scope = i >= 0 ? 'inner' : 'outer';
    } else if (fields.length > 1) {
      for (const f of fields) leave(f, 'unclear_words', [s.trim().slice(0, 60)], [old.mm, next.mm]);
      next.done = true;
    }
  }
}

function readTemperature(n, s, quote, note, known) {
  const fahrenheit = n.kind === 'f' || /화씨\s*$/.test(n.before);
  const value = Math.round(fahrenheit ? (n.value - 32) / 1.8 : n.value);
  if (value <= 0) return;
  if (n.relative) {
    if (known.max_temp_c) note('max_temp_c', known.max_temp_c + n.relative * Math.round(fahrenheit ? n.value / 1.8 : n.value), quote, { later: true });
    return;
  }
  const top = /최고|최대|\bmax|up to|highest/i.test(n.before.slice(-14)) || /^\s*(?:까지|이하)/.test(n.after);
  note('max_temp_c', value, quote, { top, later: n.later });
}

/* ---------- One value per field ---------- */

/**
 * A field that got one value is recorded. With several values the later one wins if the
 * customer marked it as a correction. Otherwise the field stays open and is asked about.
 */
function settle(facts, leave) {
  const patch = {};
  const byField = Map.groupBy(facts, (f) => f.field);
  for (const [field, all] of byField) {
    let list = all;
    if (field === 'max_temp_c' && !list.some((f) => f.later)) {
      // Several temperatures usually describe a range. Only two different maxima contradict each other.
      const tops = list.filter((f) => f.top);
      if (new Set(tops.map((f) => f.value)).size < 2) list = [tops[0] ?? list.reduce((a, b) => (b.value > a.value ? b : a))];
      else list = tops;
    }
    const lastMarked = list.findLastIndex((f) => f.later);
    if (lastMarked > 0) list = list.slice(lastMarked);
    const values = [...new Set(list.map((f) => f.value))];
    if (values.length === 1 || FIELD[field].type === 'boolean') patch[field] = list.at(-1).value;
    else leave(field, 'two_values', [...new Set(list.map((f) => f.quote))], values);
  }
  return patch;
}

/** A few words around a match, for quoting it back. */
function around(s, at, length) {
  const from = Math.max(0, s.lastIndexOf(',', at) + 1, at - 14);
  const cut = s.indexOf(',', at + length);
  const to = Math.min(s.length, cut < 0 ? s.length : cut, at + length + 12);
  const start = from && s[from - 1] !== ',' ? s.indexOf(' ', from) + 1 : from;
  const piece = s.slice(start > at ? at : start, to);
  const end = to < s.length && s[to] !== ',' ? piece.lastIndexOf(' ') : -1;
  return (end > at + length - start ? piece.slice(0, end) : piece).replace(/\s+/g, ' ').trim();
}
