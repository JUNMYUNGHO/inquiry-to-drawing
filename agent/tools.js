import { FIELDS } from '../engine/fields.js';
import { HAND_OFF_REASONS, OPEN_REASONS } from '../engine/session.js';

function schemaFor(field) {
  if (field.type === 'enum') return { type: 'string', enum: Object.keys(field.options), description: field.describe };
  // Sizes are plain numbers: "0.6" without a unit has to reach the rules as it was written.
  return { type: field.unit === 'mm' ? 'number' : field.type, description: field.describe };
}

/**
 * The tool schema carries no minimum or maximum on purpose. The API documentation says
 * that numeric bounds are enforced while the model writes, so a limit here would quietly
 * turn a request for a 2-metre oven into the largest standard size. Without it the real
 * number arrives, the rules refuse it, and the customer hears why.
 */
export const TOOLS = [
  {
    type: 'function',
    name: 'set_spec',
    description: 'Record what the customer asked for or corrected. Send only the fields the customer stated. Returns the checked spec, what a rule changed, what needs an engineer and what to ask next.',
    parameters: {
      type: 'object',
      properties: Object.fromEntries(FIELDS.map((f) => [f.key, schemaFor(f)])),
      required: [],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'leave_open',
    description: 'Mark one field as not settled, because the customer contradicts themselves, is unclear or has not decided. Removes any earlier value of that field.',
    parameters: {
      type: 'object',
      properties: {
        field: { type: 'string', enum: FIELDS.map((f) => f.key) },
        reason: { type: 'string', enum: OPEN_REASONS },
        quotes: { type: 'array', items: { type: 'string' }, description: 'The customer\'s own words, one entry per statement.' },
        candidates: { type: 'array', items: { type: 'number' }, description: 'For two_values: the values in question, in the unit of the field.' },
      },
      required: ['field', 'reason', 'quotes'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'hand_off',
    description: 'Pass the inquiry to an engineer because it needs a safety, regulatory or product decision.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', enum: HAND_OFF_REASONS },
        note: { type: 'string', description: 'One sentence for the engineer, in English, quoting what the customer said.' },
      },
      required: ['reason', 'note'],
      additionalProperties: false,
    },
  },
];
