import { resolveSpec } from '../engine/spec.js';

/** Compare what was recorded with what the customer said. Works the same for every reader. */
export function scoreCase(testCase, { raw, open, handOff, calls }) {
  const tolerance = testCase.tolerance ?? 0;
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= tolerance : a === b);

  const wrong = [];
  for (const [field, want] of Object.entries(testCase.expect)) {
    if (!same(raw[field], want)) wrong.push({ field, want, got: raw[field] ?? null });
  }
  const invented = Object.keys(raw).filter((k) => !(k in testCase.expect) && !same(testCase.optional?.[k], raw[k]));

  // A field that must stay open counts as "guessed" when the reader settled it anyway.
  const wantOpen = testCase.open ?? [];
  const gotOpen = Object.keys(open ?? {});
  const guessed = wantOpen.filter((k) => k in raw);
  const notAsked = wantOpen.filter((k) => !gotOpen.includes(k) && !(k in raw));
  const needlesslyOpen = gotOpen.filter((k) => !wantOpen.includes(k));

  const wantHandOff = testCase.handOff ?? null;
  const gotHandOff = handOff?.reason ?? null;
  const handOffOk = wantHandOff === 'any' || gotHandOff === wantHandOff;

  // Some mistakes come to light by themselves, because the page then asks for the missing
  // field or an engineer looks at the inquiry. The others would reach the drawing.
  const asked = new Set(resolveSpec(raw, open).questions.flatMap((q) => q.fields));
  const unnoticed = invented.length > 0
    || wrong.some((w) => w.got !== null || !asked.has(w.field))
    || notAsked.some((k) => !asked.has(k))
    || Boolean(wantHandOff && !handOffOk && !gotHandOff);

  return {
    pass: !wrong.length && !invented.length && !notAsked.length && !needlesslyOpen.length && handOffOk,
    fields: Object.keys(testCase.expect).length,
    wrong, invented, guessed, notAsked, needlesslyOpen,
    handOff: { want: wantHandOff, got: gotHandOff, ok: handOffOk },
    unnoticed,
    toolErrors: calls.filter((c) => c.error).length,
  };
}

/** The mistakes of one case in a sentence. */
export function explain(row) {
  if (row.error) return `did not run: ${row.error}`;
  if (row.skipped) return 'not run, because the approved amount was used up';
  const s = row.score;
  const code = (v) => `\`${v}\``;
  return [
    ...s.wrong.map((w) => `${code(w.field)} should be ${code(w.want)}, got ${code(w.got)}`),
    ...(s.invented.filter((k) => !s.guessed.includes(k)).length ? [`recorded without being said: ${s.invented.filter((k) => !s.guessed.includes(k)).map((k) => `${code(k)} = ${code(row.raw[k])}`).join(', ')}`] : []),
    ...s.guessed.map((k) => `chose ${code(row.raw[k])} for ${code(k)} instead of asking`),
    ...s.notAsked.map((k) => `did not mark ${code(k)} as open`),
    ...s.needlesslyOpen.map((k) => `asked about ${code(k)} although the message settles it`),
    ...(s.handOff.ok ? [] : [`hand-off should be ${code(s.handOff.want ?? 'none')}, got ${code(s.handOff.got ?? 'none')}`]),
  ].join('; ');
}

export function summarize(rows) {
  const done = rows.filter((r) => r.score);
  const sum = (f) => done.reduce((s, r) => s + f(r), 0);
  const times = done.map((r) => r.ms).sort((a, b) => a - b);
  const at = (q) => (times.length ? times[Math.min(times.length - 1, Math.floor(q * times.length))] : null);
  const fields = sum((r) => r.score.fields);
  const tags = {};
  for (const r of rows) {
    for (const t of r.tags) {
      tags[t] ??= { cases: 0, passed: 0 };
      tags[t].cases += 1;
      if (r.score?.pass) tags[t].passed += 1;
    }
  }
  return {
    cases: rows.length,
    ran: done.length,
    passed: done.filter((r) => r.score.pass).length,
    fields,
    fieldsCorrect: fields - sum((r) => r.score.wrong.length),
    invented: sum((r) => r.score.invented.length),
    guessed: sum((r) => r.score.guessed.length),
    unnoticed: done.filter((r) => r.score.unnoticed).length,
    handOffWrong: done.filter((r) => !r.score.handOff.ok).length,
    toolErrors: sum((r) => r.score.toolErrors),
    medianMs: at(0.5),
    p90Ms: at(0.9),
    tags,
  };
}
