import { FIELDS, INNER, sayValue } from '../engine/fields.js';
import { draftQuote } from '../engine/quote.js';

/** Fixed sentences for the offline demo reader, in the language of the message by default. */
export function composeReply({ before, session, unplaced, asksFor }, lang) {
  const ko = lang === 'ko';
  const { raw, result, handOff } = session;
  const out = [];

  const added = [];
  const changed = [];
  const sizeNew = INNER.every((k) => raw[k] !== undefined && before[k] === undefined);
  if (sizeNew) added.push(`${ko ? '내부 ' : 'inside '}${INNER.map((k) => raw[k]).join(' × ')} mm`);
  for (const f of FIELDS) {
    if (raw[f.key] === before[f.key] || raw[f.key] === undefined || (sizeNew && INNER.includes(f.key))) continue;
    const name = ko ? f.ko : f.label.toLowerCase();
    if (before[f.key] === undefined) added.push(f.type === 'boolean' && !ko ? `${raw[f.key] ? '' : 'no '}${name}` : `${name} ${sayValue(f.key, raw[f.key], lang)}`);
    else changed.push(ko ? `${name} ${sayValue(f.key, before[f.key], lang)} → ${sayValue(f.key, raw[f.key], lang)}` : `${name} from ${sayValue(f.key, before[f.key])} to ${sayValue(f.key, raw[f.key])}`);
  }
  if (added.length) out.push(ko ? `기록한 내용: ${added.join(', ')}.` : `Recorded: ${added.join(', ')}.`);
  if (changed.length) out.push(ko ? `바꾼 내용: ${changed.join(', ')}.` : `Changed: ${changed.join(', ')}.`);
  for (const r of result.readings) if (raw.handle_side !== before.handle_side) out.push(r[lang]);
  if (added.length || changed.length) for (const n of [...result.corrections, ...result.blockers].slice(0, 3)) out.push(n[lang]);
  if (unplaced.length) {
    out.push(ko ? `어느 항목인지 알 수 없어 기록하지 않은 숫자: ${unplaced.join(', ')}.` : `Not recorded, because it is unclear what it belongs to: ${unplaced.join(', ')}.`);
  }

  if (asksFor && result.confirmed.size) {
    const q = draftQuote(result);
    if (asksFor === 'time') out.push(ko ? '납기는 이 데모에서 계산하지 않습니다. 담당자가 확인해야 합니다.' : 'This demo does not work out a delivery time. A person has to confirm it.');
    else if (result.confirmed.temperature) out.push(ko ? `가상 단가로 계산한 견적 초안은 ${q.total.toLocaleString('ko-KR')}크레딧입니다. 실제 금액이 아닙니다.` : `The quote draft is ${q.total.toLocaleString('en-US')} made-up credits. It is not a real price.`);
  }

  if (handOff) {
    const why = {
      flammable_or_explosive: ['인화성 물질이나 폭발 위험이 관련되어', 'a flammable substance or an explosion risk is involved'],
      regulated_validation: ['규제나 밸리데이션이 관련되어', 'regulated use or validation is involved'],
      other_product: ['건조기가 아닌 제품이라', 'this is about another product'],
      other: ['추가 판단이 필요해', 'it needs a decision'],
    }[handOff.reason];
    out.push(ko ? `${why[0]} 엔지니어가 확인해야 합니다.` : `An engineer has to look at this, because ${why[1]}.`);
    if (handOff.reason === 'other_product') return out.join(' ');
  }
  const next = result.questions[0];
  if (next) out.push(next[lang]);
  else if (!added.length && !changed.length && !handOff && !asksFor) out.push(ko ? '사양으로 옮길 내용을 찾지 못했습니다.' : 'I found nothing in this message to put into the spec.');
  return out.join(' ');
}
