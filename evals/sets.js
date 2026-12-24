import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { FIELD, cleanRaw } from '../engine/fields.js';
import { HAND_OFF_REASONS } from '../engine/session.js';

/**
 * dev      used while the rules and the prompt were written
 * holdout  written and locked before the offline reader existed, never used to change it
 * blind    a place for inquiries written by someone who has not seen this code
 */
export const SETS = ['dev', 'holdout', 'blind'];

export async function loadSet(name) {
  if (!SETS.includes(name)) throw new Error(`Unknown set: ${name}. Use one of ${SETS.join(', ')}.`);
  let bytes;
  try {
    bytes = await readFile(new URL(`${name}/cases.json`, import.meta.url));
  } catch {
    return null;
  }
  if (name === 'holdout') {
    const lock = JSON.parse(await readFile(new URL('holdout/lock.json', import.meta.url), 'utf8'));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== lock.sha256) throw new Error('evals/holdout/cases.json was changed after it was locked.');
  }
  const cases = JSON.parse(bytes);
  const problems = checkCases(cases);
  if (problems.length) throw new Error(`evals/${name}/cases.json cannot be used:\n- ${problems.join('\n- ')}`);
  return cases;
}

/** What is wrong with a list of cases, in words that help whoever wrote it. */
export function checkCases(cases) {
  if (!Array.isArray(cases) || !cases.length) return ['The file has to be a list of cases.'];
  const problems = [];
  const seen = new Set();
  cases.forEach((c, i) => {
    const name = typeof c?.id === 'string' && c.id ? c.id : `case ${i + 1}`;
    const say = (text) => problems.push(`${name}: ${text}`);
    if (typeof c?.id !== 'string' || !c.id) say('needs an "id".');
    else if (seen.has(c.id)) say('uses an id that another case already has.');
    seen.add(c?.id);
    if (typeof c?.about !== 'string') say('needs an "about" sentence.');
    if (!Array.isArray(c?.tags)) say('needs a list of "tags". It may be empty.');
    if (!Array.isArray(c?.turns) || !c.turns.length || c.turns.some((t) => typeof t !== 'string' || !t.trim())) say('needs "turns", a list with at least one message.');
    for (const part of ['expect', 'optional']) {
      const values = c?.[part] ?? (part === 'optional' ? {} : null);
      if (!values || typeof values !== 'object' || Array.isArray(values)) { say(`needs "${part}" as an object of fields.`); continue; }
      const kept = cleanRaw(values);
      for (const [k, v] of Object.entries(values)) {
        if (!FIELD[k]) say(`"${part}" has an unknown field, ${k}.`);
        else if (kept[k] !== v) say(`${JSON.stringify(v)} is not a usable value for ${k}.`);
      }
    }
    for (const k of c?.open ?? []) {
      if (!FIELD[k]) say(`"open" has an unknown field, ${k}.`);
      else if (k in (c.expect ?? {})) say(`${k} cannot be both expected and open.`);
    }
    if (c?.handOff && c.handOff !== 'any' && !HAND_OFF_REASONS.includes(c.handOff)) say(`has an unknown hand-off reason, ${c.handOff}.`);
  });
  return problems;
}
