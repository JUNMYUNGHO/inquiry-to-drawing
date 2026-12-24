import { FIELD, INNER, cleanRaw, mergeRaw } from './fields.js';
import { resolveSpec } from './spec.js';
import { draftQuote } from './quote.js';

export const HAND_OFF_REASONS = ['flammable_or_explosive', 'regulated_validation', 'other_product', 'other'];
export const OPEN_REASONS = ['two_values', 'unclear_words', 'undecided'];

/** What a reader gets back after a call: short, and only facts it may repeat to the customer. */
export function summarize(result) {
  const { spec, derived } = result;
  const quote = draftQuote(result);
  return {
    spec,
    follows_from_what_was_said: result.readings.map((r) => r.en),
    changed_by_a_rule: result.corrections.map((c) => c.en),
    needs_engineer: result.blockers.map((b) => b.en),
    ask_next: result.questions[0] ? { en: result.questions[0].en, ko: result.questions[0].ko } : null,
    more_questions: Math.max(0, result.questions.length - 1),
    outside_mm: derived.outer,
    volume_l: Math.round(derived.volumeL),
    heater_kw: derived.heaterKw,
    power: derived.power,
    weight_kg: derived.weightKg,
    quote_draft: { total: quote.total, currency: quote.currency, note: quote.note },
  };
}

/**
 * The record of one inquiry. Both readers, the offline one and Grok, write to it through
 * the same three calls, so everything after the reading is identical.
 */
export function createSession({ raw = {}, open = {}, handOff = null } = {}) {
  const session = {
    raw: cleanRaw(raw),
    open: Object.fromEntries(Object.entries(open ?? {}).filter(([k]) => FIELD[k])),
    handOff,
    result: null,
    calls: [],
    run(name, input) {
      let args = input;
      let output;
      try {
        if (typeof input === 'string') args = JSON.parse(input || '{}');
        output = ACTIONS[name] ? ACTIONS[name](session, args) : fail(`Unknown tool: ${name}`);
      } catch (err) {
        output = { error: err.message };
      }
      session.calls.push({ name, arguments: args, error: output.error ?? null });
      return output;
    },
    /** Take over the answer to a question, for example from a button on the page. */
    answer({ patch = {}, drop = [] }) {
      for (const key of drop) { delete session.raw[key]; delete session.open[key]; }
      if (Object.keys(patch).length) ACTIONS.set_spec(session, patch);
      session.result = resolveSpec(session.raw, session.open);
      return session.result;
    },
  };
  session.result = resolveSpec(session.raw, session.open);
  return session;
}

const fail = (message) => { throw new Error(message); };

const ACTIONS = {
  set_spec(session, args) {
    const patch = cleanRaw(args);
    session.raw = mergeRaw(session.raw, patch);
    for (const key of Object.keys(patch)) delete session.open[key];
    if (patch.handle_side) delete session.open.hinge_side; // the handle settles the hinge of a single door
    if (patch.capacity_l && !INNER.some((k) => k in patch)) for (const k of INNER) delete session.open[k];
    session.result = resolveSpec(session.raw, session.open);
    return summarize(session.result);
  },
  leave_open(session, args) {
    if (!FIELD[args?.field]) fail(`Unknown field: ${args?.field}`);
    if (!OPEN_REASONS.includes(args.reason)) fail(`Unknown reason: ${args.reason}`);
    delete session.raw[args.field];
    session.open[args.field] = {
      reason: args.reason,
      quotes: (Array.isArray(args.quotes) ? args.quotes : []).slice(0, 4).map((q) => String(q).slice(0, 80)),
      candidates: (Array.isArray(args.candidates) ? args.candidates : []).slice(0, 4)
        .map((v) => cleanRaw({ [args.field]: v })[args.field]).filter((v) => v !== undefined),
    };
    session.result = resolveSpec(session.raw, session.open);
    return summarize(session.result);
  },
  hand_off(session, args) {
    if (!HAND_OFF_REASONS.includes(args?.reason)) fail(`Unknown reason: ${args?.reason}`);
    session.handOff = { reason: args.reason, note: String(args.note ?? '').slice(0, 400) };
    return { ok: true, message: 'An engineer will read this inquiry.' };
  },
};
