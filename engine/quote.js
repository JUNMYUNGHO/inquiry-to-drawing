import { PRICES, SHELF } from './catalog.js';
import { FIELD } from './fields.js';

const toTen = (n) => Math.round(n / 10) * 10;

/** Quote draft from the invented price list in catalog.js. It is not an offer. */
export function draftQuote({ spec, derived }) {
  const body = (PRICES.base + derived.volumeL * PRICES.perLitre) * PRICES.classFactor[spec.temp_class_c];
  const lines = [{ label: `Oven body, ${Math.round(derived.volumeL)} L, ${spec.temp_class_c} °C class`, amount: body }];
  const add = (label, amount) => { if (amount) lines.push({ label, amount }); };

  if (spec.inner_material === 'sus316l') add('SUS316L inside chamber', body * PRICES.sus316lFactor);
  if (spec.door === 'double') add('Double door', PRICES.doubleDoor);
  if (spec.window) add('Window in the door', PRICES.window * derived.leaves);
  const extra = Math.max(0, spec.shelves - SHELF.included);
  add(`Extra shelves, ${extra}`, extra * PRICES.extraShelf);
  add(`${FIELD.controller.options[spec.controller]} controller`, PRICES.controller[spec.controller]);
  for (const key of ['casters', 'cable_port', 'recorder', 'calibration_certificate']) {
    if (spec[key]) add(FIELD[key].label, PRICES[key]);
  }

  const unit = toTen(lines.reduce((s, l) => s + l.amount, 0));
  return {
    currency: PRICES.currency,
    lines: lines.map((l) => ({ ...l, amount: Math.round(l.amount) })),
    unit,
    quantity: spec.quantity,
    total: unit * spec.quantity,
    note: 'Invented prices in invented credits. Not an offer.',
  };
}
