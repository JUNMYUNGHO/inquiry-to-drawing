import {
  FIELDS, FIELD, changedRows, cleanRaw, compareSheet, createSession, draftQuote, drawSheet, mergeRaw, resolveSpec, sayValue, toDxf, toSvg, workOrder,
} from '../engine/index.js';
import { OFFLINE, readOffline } from '../reader/offline.js';
import { EXAMPLES } from './examples.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const today = () => new Date().toLocaleDateString('sv-SE'); // yyyy-mm-dd in local time
const money = (n) => n.toLocaleString('en-US');
const letter = (i) => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Who produced a revision. The name is printed on the drawing. */
const READER = {
  offline: OFFLINE.name,
  grok: (model) => `Grok API, ${model}`,
  hand: 'Entered by hand',
};

const state = {
  revisions: [], // { id, raw, open, result, readBy, cause }
  handOff: null,
  handOffCleared: false,
  approval: null,
  history: [],
  queue: [],
  grok: { on: false, model: null },
  busy: false,
  before: null,
  after: null,
};
const current = () => state.revisions.at(-1);
const mode = () => document.querySelector('input[name="mode"]:checked').value;
let sheet;

/* ---------- Revisions ---------- */

function addRevision({ raw, open }, { readBy, cause }) {
  const previous = current();
  if (previous && same(previous.raw, raw) && same(Object.keys(previous.open), Object.keys(open))) return false;
  state.revisions.push({ id: letter(state.revisions.length), raw, open, result: resolveSpec(raw, open), readBy, cause });
  state.approval = null; // a new revision needs a new approval
  state.before = state.revisions.length > 1 ? state.revisions.length - 2 : null;
  state.after = state.revisions.length - 1;
  fillFields(previous?.raw);
  render();
  return true;
}

function render() {
  const rev = current();
  $('below').hidden = !rev;
  if (!rev) {
    $('state').textContent = 'Nothing read yet.';
    $('sheet').replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'No drawing yet' }), el('p', { textContent: 'Read a message to get a first revision.' })));
  } else {
    sheet = drawSheet(rev.result, { date: today(), revision: rev.id, readBy: rev.readBy, approval: state.approval });
    $('sheet').innerHTML = toSvg(sheet);
    const n = rev.result.questions.length;
    $('state').textContent = `Revision ${rev.id}. ${rev.readBy === READER.hand ? 'Entered by hand' : `Read by: ${rev.readBy}`}. ${n ? `${n} ${n === 1 ? 'question' : 'questions'} open.` : 'No open questions.'}`;
    renderPoints(rev.result);
    renderApproval(rev.result);
  }
  renderCompare();
  renderQuote(rev?.result);
  renderWork(rev?.result);
}

/* ---------- Views ---------- */

function table(head, rows, { numeric = [], classes = [] } = {}) {
  const cell = (tag, v, i) => {
    const node = el(tag, { className: [numeric.includes(i) ? 'n' : '', tag === 'td' ? classes[i] ?? '' : ''].join(' ').trim() });
    node.append(v);
    return node;
  };
  return el('div', { className: 'scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, ...head.map((h, i) => cell('th', h, i)))),
    el('tbody', {}, ...rows.map((r) => el('tr', { className: r.total ? 'total' : '' }, ...(r.total ?? r).map((v, i) => cell('td', v, i)))))));
}

const nothing = (title, text) => el('div', { className: 'empty' }, el('h2', { textContent: title }), el('p', { textContent: text }));

function renderCompare() {
  const view = $('view-compare');
  const revs = state.revisions;
  if (revs.length < 2) {
    view.replaceChildren(nothing('Nothing to compare yet', revs.length ? 'There is only revision A so far. Send a correction, such as "높이를 900으로 바꿔주세요", or change a field by hand. Both states then appear here on one sheet.' : 'Read a message first.'));
    return;
  }
  const [a, b] = [revs[state.before], revs[state.after]];
  const pick = (label, key) => {
    const select = el('select', { id: `pick-${key}`, onchange: (e) => { state[key] = Number(e.target.value); renderCompare(); $(`pick-${key}`).focus(); } },
      ...revs.map((r, i) => el('option', { value: i, textContent: `Rev. ${r.id}: ${r.cause}`.slice(0, 60), selected: i === state[key] })));
    return el('div', {}, el('label', { htmlFor: `pick-${key}`, textContent: label }), select);
  };
  const overlay = compareSheet({ result: a.result, name: `Rev. ${a.id}` }, { result: b.result, name: `Rev. ${b.id}` });
  const box = el('div', { className: 'sheet' });
  box.innerHTML = toSvg(overlay);
  const rows = changedRows(a.result, b.result);
  view.replaceChildren(
    el('div', { className: 'between' }, pick('Before', 'before'), pick('After', 'after'),
      el('div', { className: 'files' },
        el('button', { type: 'button', textContent: 'Comparison as DXF', onclick: () => download(`${overlay.number}.dxf`, 'application/dxf', toDxf(overlay)) }),
        el('button', { type: 'button', textContent: 'Comparison as SVG', onclick: () => download(`${overlay.number}.svg`, 'image/svg+xml', toSvg(overlay)) }))),
    box,
    rows.length ? table(['Spec', `Rev. ${a.id}`, `Rev. ${b.id}`], rows, { classes: ['', 'was', 'now'] }) : el('p', { textContent: 'The spec is the same in both.', style: 'margin-top:16px' }),
  );
}

function renderQuote(result) {
  const view = $('view-quote');
  if (!result) { view.replaceChildren(el('h2', { textContent: 'No quote yet' }), el('p', { textContent: 'Read a message first.' })); return; }
  const q = draftQuote(result);
  const rows = q.lines.map((l) => [l.label, money(l.amount)]);
  if (q.quantity > 1) rows.push(['One unit, rounded', money(q.unit)]);
  rows.push({ total: [q.quantity > 1 ? `Total for ${q.quantity} units` : 'Total, rounded', money(q.total)] });
  view.replaceChildren(
    el('h2', { textContent: `Quote draft for revision ${current().id}` }),
    el('p', { className: 'note', textContent: `Invented prices in invented credits, not in a real currency. This is not an offer.${result.ready ? '' : ' Some points are still open, so the figures can change.'}` }),
    table(['Item', 'Credits'], rows, { numeric: [1] }),
  );
}

function renderWork(result) {
  const view = $('view-work');
  if (!result) { view.replaceChildren(el('h2', { textContent: 'No work order yet' }), el('p', { textContent: 'Read a message first.' })); return; }
  const w = workOrder(result);
  view.replaceChildren(
    el('h2', { textContent: `Work order for ${sheet.number}, revision ${current().id}` }),
    el('p', { className: 'note', textContent: state.approval ? `Demo only. Never fabricate. Reviewed by ${state.approval.name}, ${state.approval.date}.` : 'Review draft only. Never fabricate from this drawing.' }),
    el('h3', { textContent: 'Cut list' }),
    table(['Part', 'Material', 'Size in mm', 'Pieces', 'Area in m²'], w.panels.map((p) => [p.part, p.material, `${p.a} x ${p.b}`, String(p.qty), p.areaM2.toFixed(2)]), { numeric: [3, 4] }),
    el('p', { className: 'hint', textContent: `Flat sizes without bending allowance. Insulation: ${w.insulationM3.toFixed(2)} m³.`, style: 'margin-top:10px' }),
    el('h3', { textContent: 'Steps' }),
    el('ol', {}, ...w.steps.map((s) => el('li', { textContent: s }))),
  );
}

/* ---------- Points to settle ---------- */

function renderPoints(result) {
  const item = (kind, title, text, answers = []) => el('li', { className: kind }, el('b', { textContent: title }), text,
    answers.length > 0 && el('div', { className: 'answers' }, ...answers.map((a) => el('button', { type: 'button', textContent: a.en, onclick: () => takeAnswer(a) }))));
  const title = { conflict: 'Contradiction: ask the customer', unit: 'Unit: ask the customer', unclear: 'Not settled: ask the customer', missing: 'Missing: ask the customer' };
  const items = [
    ...(state.handOff ? [item('stop', 'Passed to an engineer', state.handOff.note || state.handOff.reason)] : []),
    ...result.questions.map((q) => item('ask', title[q.reason], q.en, q.answers)),
    ...result.blockers.map((b) => item('stop', 'An engineer has to decide', b.en)),
    ...result.corrections.map((c) => item('changed', 'Changed by a design rule', c.en)),
    ...result.readings.map((r) => item('', 'Follows from what was said', r.en)),
  ];
  $('points').replaceChildren(...(items.length ? items : [item('', 'Nothing left', 'The request is complete and fits the standard rules.')]));
}

function takeAnswer(answer) {
  const rev = current();
  const session = createSession({ raw: rev.raw, open: rev.open });
  session.answer(answer);
  say('hand', 'Answered on the page', answer.en);
  state.history.push({ role: 'user', content: answer.en }, { role: 'assistant', content: 'Recorded.' });
  addRevision(session, { readBy: READER.hand, cause: answer.en });
}

/* ---------- Approval and files ---------- */

function renderApproval(result) {
  const form = $('approval');
  if (state.approval) {
    const save = (label, name, type, make) => el('button', { type: 'button', textContent: label, onclick: () => download(name, type, make()) });
    form.replaceChildren(
      el('p', { textContent: `Revision ${current().id} was approved by ${state.approval.name}, ${state.approval.date}. Any change cancels the approval.` }),
      el('div', { className: 'files' },
        save('Drawing as DXF', `${sheet.number}.dxf`, 'application/dxf', () => toDxf(sheet)),
        save('Drawing as SVG', `${sheet.number}.svg`, 'image/svg+xml', () => toSvg(sheet)),
        save('Cut list as CSV', `${sheet.number}-cut-list.csv`, 'text/csv', () => cutListCsv(result))),
    );
    return;
  }
  const blocked = !result.ready || (state.handOff && !state.handOffCleared);
  const name = el('input', { id: 'approver', placeholder: 'Your name', autocomplete: 'name', maxLength: 40 });
  name.setAttribute('aria-label', 'Your name');
  const tick = el('input', { type: 'checkbox', id: 'cleared', checked: state.handOffCleared, onchange: (e) => { state.handOffCleared = e.target.checked; renderApproval(result); $('cleared').focus(); } });
  form.replaceChildren(
    ...(state.handOff ? [el('label', { className: 'tick' }, tick, 'An engineer has reviewed this inquiry.')] : []),
    el('p', { textContent: blocked ? 'Settle the points marked in red first.' : 'After approval you can download the drawing and the cut list.' }),
    el('div', { className: 'row' }, name, el('button', { className: 'primary', type: 'submit', textContent: 'Approve drawing', disabled: Boolean(blocked) })),
  );
}

$('approval').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('approver')?.value.trim();
  if (!name) { $('approver')?.focus(); return; }
  state.approval = { name, date: today() };
  render();
});

function cutListCsv(result) {
  // A leading = + - or @ would run as a formula in a spreadsheet, so those cells become text.
  const cell = (v) => { const s = String(v); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return '\ufeff' + [['Part', 'Material', 'Width mm', 'Height mm', 'Pieces'], ...workOrder(result).panels.map((p) => [p.part, p.material, p.a, p.b, p.qty])].map((r) => r.map(cell).join(',')).join('\r\n');
}

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- Form: what the customer said, not the defaults ---------- */

function buildFields() {
  $('fields').replaceChildren(...FIELDS.map((f) => {
    const id = `f-${f.key}`;
    let input;
    if (f.type === 'boolean' || f.type === 'enum') {
      const options = f.type === 'boolean' ? { true: 'Yes', false: 'No' } : f.options;
      input = el('select', { id }, el('option', { value: '', textContent: 'Not mentioned' }), ...Object.entries(options).map(([value, textContent]) => el('option', { value, textContent })));
    } else {
      input = el('input', { id, type: 'number', min: 0, step: 'any', inputMode: 'decimal' });
    }
    input.addEventListener('change', () => {
      const text = input.value;
      const rev = current();
      const rest = { ...rev.raw };
      const open = { ...rev.open };
      delete rest[f.key];
      delete open[f.key];
      const raw = text === '' ? rest : mergeRaw(rest, { [f.key]: f.type === 'boolean' ? text === 'true' : f.type === 'enum' ? text : Number(text) });
      addRevision({ raw, open }, { readBy: READER.hand, cause: `${f.label} changed by hand` });
    });
    return el('div', { id: `w-${f.key}` }, el('label', { htmlFor: id, textContent: f.label }), el('div', { className: 'control' }, input, f.unit ? el('span', { className: 'unit', textContent: f.unit }) : null));
  }));
}

function fillFields(changedFrom) {
  const raw = current()?.raw ?? {};
  for (const f of FIELDS) {
    const value = raw[f.key];
    $(`f-${f.key}`).value = value === undefined ? '' : String(value);
    $(`w-${f.key}`).classList.toggle('changed', Boolean(changedFrom) && changedFrom[f.key] !== value);
  }
}
$('spec').addEventListener('submit', (e) => e.preventDefault());

/* ---------- Conversation ---------- */

function say(kind, title, text, { who, calls, en } = {}) {
  const node = el('li', { className: kind }, el('h3', { textContent: title }), who && el('p', { className: 'who', textContent: who }),
    el('p', { className: 'said', textContent: text }), en && el('p', { className: 'gloss', textContent: `In English: ${en}` }));
  if (calls?.length) {
    node.append(el('details', {}, el('summary', { textContent: `What was recorded, ${calls.length} ${calls.length === 1 ? 'step' : 'steps'}` }),
      el('pre', { textContent: calls.map((c) => `${c.name} ${JSON.stringify(c.arguments)}${c.error ? `\n  refused: ${c.error}` : ''}`).join('\n') })));
  }
  $('thread').append(node);
}

function clear() {
  $('thread').replaceChildren();
  Object.assign(state, { revisions: [], handOff: null, handOffCleared: false, approval: null, history: [], queue: [], before: null, after: null });
}

/** Put the next message of the chosen example into the box. */
function nextInExample() {
  const next = state.queue[0];
  $('message').value = next?.text ?? '';
  $('gloss').textContent = next ? [next.en && `In English: ${next.en}`, state.revisions.length && 'This is the next message of the example.'].filter(Boolean).join(' ') : '';
}

function setBusy(busy) {
  state.busy = busy;
  $('read').disabled = busy;
  $('read').textContent = busy ? 'Reading' : 'Read message';
}

async function readMessage(message) {
  const rev = current();
  const input = { message, raw: rev?.raw ?? {}, open: rev?.open ?? {}, handOff: state.handOff };
  if (mode() === 'offline') return readOffline(input);
  const res = await fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...input, history: state.history }) });
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}

$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = $('message').value.trim();
  if (!message || state.busy) return;
  const scripted = state.queue[0]?.text === message ? state.queue[0] : null;
  say('customer', 'Customer', message, { en: scripted?.en });
  setBusy(true);
  try {
    const out = await readMessage(message);
    const grok = out.reader === 'grok';
    say(out.reader, grok ? 'Grok' : 'Offline demo reader', out.reply || 'Recorded without a reply.', { who: grok ? `Real answer from ${out.model}` : 'Fixed rules, no AI model', calls: out.calls, en: out.english });
    state.history.push({ role: 'user', content: message }, { role: 'assistant', content: out.reply || 'Recorded.' });
    if (out.handOff && !same(out.handOff, state.handOff)) { state.handOff = out.handOff; state.handOffCleared = false; }
    if (!addRevision({ raw: cleanRaw(out.raw), open: out.open }, { readBy: grok ? READER.grok(out.model) : READER.offline, cause: message })) render();
    if (scripted) state.queue.shift();
    else state.queue = [];
    nextInExample();
  } catch (err) {
    say('problem', 'Not read', err.message || 'The server did not answer. Try again.');
  } finally {
    setBusy(false);
  }
});

$('example').append(...EXAMPLES.map((x, i) => el('option', { value: i, textContent: x.title })), el('option', { value: '', textContent: 'My own message' }));
$('example').addEventListener('change', () => startExample());
$('fresh').addEventListener('click', () => { startExample(); $('message').focus(); });

function startExample() {
  clear();
  const example = EXAMPLES[$('example').value];
  state.queue = example ? [...example.turns] : [];
  fillFields();
  render();
  nextInExample();
}

/* ---------- Test results ---------- */

/** What went wrong with one inquiry, in words a visitor understands. */
function mistakeOf({ score, raw }) {
  const name = (k) => FIELD[k].label;
  const value = (k, v) => (v === null ? 'nothing recorded' : sayValue(k, v));
  return [
    ...score.wrong.map((w) => `${name(w.field)}: ${value(w.field, w.got)} instead of ${sayValue(w.field, w.want)}.`),
    ...score.invented.map((k) => `${name(k)}: ${sayValue(k, raw[k])} recorded, although the customer did not settle it.`),
    ...score.notAsked.map((k) => `${name(k)}: not marked as open.`),
    ...score.needlesslyOpen.map((k) => `${name(k)}: asked about, although the message settles it.`),
    ...(score.handOff.ok ? [] : [score.handOff.got ? 'Passed to an engineer for the wrong reason.' : 'Not passed to an engineer.']),
    ...(score.unnoticed ? [] : ['The demo would flag this.']),
  ].join(' ');
}

const SET_NAMES = { dev: 'Development set', holdout: 'Held-out set', blind: 'Independent set' };

async function loadResults() {
  const get = async (name) => {
    if (globalThis.RECORDED) return globalThis.RECORDED[name] ?? null;
    try {
      const res = await fetch(`evals/results/${name}.json`);
      return res.ok ? await res.json() : null;
    } catch { return null; }
  };
  const index = await get('index');
  const all = {};
  for (const name of index?.files ?? []) all[name] = await get(name);
  renderTests(all);
}

function renderTests(all) {
  const reports = Object.values(all).filter(Boolean);
  const find = (reader, set) => reports.find((r) => r.reader === reader && r.set === set);
  const sets = Object.keys(SET_NAMES).filter((s) => reports.some((r) => r.set === s));
  const view = $('view-tests');
  if (!sets.length) { view.replaceChildren(el('h2', { textContent: 'No test results here' }), el('p', { textContent: 'Run "npm run eval" to record them.' })); return; }
  const score = (r) => (r ? `${r.summary.passed} of ${r.summary.cases}` : 'Not run yet');
  const grok = reports.find((r) => r.reader === 'grok');
  const row = (reader, set, id) => find(reader, set)?.rows.find((r) => r.id === id);
  const outcome = (r) => (!r ? 'Not run yet' : r.error || r.skipped ? 'Not read' : r.score.pass ? 'Right' : mistakeOf(r));
  const mistakes = sets.flatMap((set) => {
    const readers = ['offline', 'grok'];
    const ids = [...new Set(readers.flatMap((r) => (find(r, set)?.rows ?? []).filter((x) => !x.score?.pass).map((x) => x.id)))];
    return ids.map((id) => {
      const [a, b] = readers.map((r) => row(r, set, id));
      return [`${id}: ${(a ?? b).about}`, outcome(a), outcome(b), el('button', { type: 'button', textContent: 'Show', onclick: () => showRecorded([[a, find('offline', set)], [b, find('grok', set)]]) })];
    });
  });
  view.replaceChildren(
    el('h2', { textContent: 'How well is a message read?' }),
    el('p', { textContent: 'Made-up inquiries with known answers. A message counts only if every field, every open point and the hand-off decision are right.' }),
    el('p', { textContent: grok ? `The Grok API column was recorded with ${grok.model} on ${grok.date.slice(0, 10)}.` : 'The Grok API has not been called yet, so its column is empty.' }),
    el('h3', { textContent: 'Read without any mistake' }),
    table(['', 'Offline demo reader', 'Grok API'], sets.map((s) => [SET_NAMES[s], score(find('offline', s)), score(find('grok', s))])),
    el('p', { className: 'hint', textContent: 'Both sets are synthetic and from the same authors. The rules were written using only the development set. Independent validation is still needed.', style: 'margin-top:10px' }),
    el('h3', { textContent: 'Inquiries with a mistake' }),
    mistakes.length ? table(['Inquiry', 'Offline demo reader', 'Grok API', ''], mistakes) : el('p', { textContent: 'None.' }),
    mistakes.length ? el('p', { className: 'hint', textContent: 'The demo can ask about a missing value or refer a request to an engineer. Some errors can still go unflagged.', style: 'margin-top:10px' }) : '',
  );
}

/** Load a recorded inquiry with the answers exactly as they were recorded, one revision for each reader. */
function showRecorded(runs) {
  clear();
  $('example').value = '';
  nextInExample();
  const read = runs.filter(([row]) => row?.score);
  read[0][0].turns.forEach((t, i) => {
    say('customer', 'Customer', t.message);
    for (const [row, report] of read) {
      const grok = report.reader === 'grok';
      say(report.reader, grok ? 'Grok' : 'Offline demo reader', row.turns[i].reply || (report.recordsNote ? 'Only the final fields were saved. See the comparison below.' : 'No reply.'), { who: `Recorded test run, ${grok ? report.model : 'fixed rules, no AI model'}`, calls: row.turns[i].calls });
    }
  });
  for (const [row, report] of read) {
    const name = report.reader === 'grok' ? READER.grok(report.model) : READER.offline;
    state.handOff = row.handOff ?? state.handOff;
    addRevision({ raw: cleanRaw(row.raw), open: row.open }, { readBy: `${name}, recorded test`, cause: name });
  }
  showTab($(state.revisions.length > 1 ? 'tab-compare' : 'tab-drawing'));
  $('state').scrollIntoView({ block: 'nearest' });
}

/* ---------- Tabs, mode, start ---------- */

const tabs = [...document.querySelectorAll('[role="tab"]')];
function showTab(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => showTab(tab));
  tab.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    showTab(next);
    next.focus();
  });
});

async function checkGrok() {
  let status = null;
  try {
    const res = await fetch('api/status');
    if (res.ok) status = await res.json();
  } catch { /* a static host has no server */ }
  state.grok = { on: Boolean(status?.grok), model: status?.model };
  document.querySelector('input[value="grok"]').disabled = !state.grok.on;
  $('grok-note').textContent = state.grok.on ? `Sends the message to ${status.model}. Every message costs money.`
    : status?.reason === 'not_allowed' ? 'A key is set, but paid calls are not switched on for this server.'
      : 'Not connected here. It needs a server with an API key.';
}

buildFields();
if (location.hash === '#volume') {
  const volume = EXAMPLES.findIndex(item => item.title === 'Size and volume disagree');
  if (volume >= 0) $('example').value = String(volume);
}
startExample();
$('composer').requestSubmit(); // read the first message right away, so the page opens with a result
checkGrok();
loadResults();
