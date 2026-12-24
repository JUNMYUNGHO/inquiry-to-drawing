// Recorded on 2026-12-24. This replays scoring only. No network or credentials.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { loadSet } from './evals/sets.js';

const instruction = 'Extract five fields from each independent fictional oven inquiry below. The symbol | separates successive customer messages in one inquiry. Return plain CSV only, one row per ID, in the order id,width_mm,depth_mm,height_mm,max_temp_C,hinge. Use interior dimensions in millimetres and the highest requested operating temperature in Celsius, rounding conversions to the nearest integer. Default unlabeled dimensions are W x D x H in mm. Respect explicit axis labels and corrections. Hinge means a confirmed hinge side from the front (left or right). Use - for absent, uncertain or unresolved values. Do not design equipment, give advice or include other fields.';
// One Grok web response, Fast mode. No post-hoc corrections.
const csv = `id,width_mm,depth_mm,height_mm,max_temp_C,hinge
h01,750,600,1000,130,-
h02,550,450,600,90,right
h03,500,500,500,100,right
h04,600,500,600,120,left
h05,600,500,650,150,left
h06,700,600,800,180,-
h07,800,500,700,110,-
h08,600,600,900,70,-
h09,600,500,750,160,-
h10,500,500,500,60,-
h11,-,-,-,200,-
h12,500,500,900,140,-
h13,-,-,-,110,-
h14,400,400,500,60,-
h15,-,-,-,80,-
h16,600,600,600,130,-
h17,-,-,-,105,-
h18,800,600,1200,220,-
h19,900,700,1000,150,-
h20,700,700,900,200,-
h21,900,700,1200,75,-
h22,-,-,-,-,-
h23,762,610,914,177,left
h24,800,600,900,200,-
h25,600,500,700,120,left
h26,600,500,900,150,-
h27,650,550,800,95,-
h28,500,450,600,140,left
h29,-,-,-,240,-
h30,-,-,-,80,-`;

const cases = await loadSet('holdout'); // verifies the original file against its lock
const prompt = [instruction, ...cases.map(c => c.id + ' ' + c.turns.join(' | '))].join('\n');
if (process.argv[2] === '--prompt') { console.log(prompt); process.exit(0); }
if (process.argv[2] === '--csv') { console.log(csv); process.exit(0); }
const fields = ['inner_width_mm', 'inner_depth_mm', 'inner_height_mm', 'max_temp_c', 'hinge_side'];
const offline = JSON.parse(await readFile(new URL('./evals/results/offline-holdout.json', import.meta.url), 'utf8'));
const web = csv.split('\n').slice(1).map(line => {
  const [id, ...values] = line.split(',');
  assert.equal(values.length, fields.length);
  return {id, raw: Object.fromEntries(fields.map((key, i) => [key, values[i]]))};
});
for (const [reader, rows] of [['Offline rules', offline.rows], ['Grok web (Fast)', web]]) {
  assert.deepEqual(rows.map(r => r.id), cases.map(c => c.id));
  const errors = [];
  let blanks = 0;
  for (const [i, {id, expect}] of cases.entries()) {
    for (const field of fields) {
      const expected = String(expect[field] ?? '-');
      const actual = String(rows[i].raw[field] ?? '-');
      if (expected === '-') blanks++;
      if (expected !== actual) errors.push({id,field,expected,actual});
    }
  }
  const count = cases.length * fields.length;
  console.log(reader, {rowsMatched: cases.length - new Set(errors.map(x => x.id)).size,
    totalRows: cases.length, fieldsMatched: count - errors.length, totalFields: count,
    filledWithoutConfirmation: errors.filter(e => e.expected === '-').length, expectedBlanks: blanks});
  console.table(errors);
}
