import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { cases } from './grok.mjs';

const page = readFileSync(new URL('index.html', import.meta.url), 'utf8');
const source = page.split('<script id="engine">')[1].split('</script>')[0];
const { extract, extractBaseline } = runInNewContext(source + '\n({extract,extractBaseline})');
const rows = cases.map(({id, rfq, expected}) => ({
  id, target: expected.hinge,
  initial: extractBaseline(rfq).hinge,
  revised: extract(rfq).hinge
}));
console.log('Offline development cases. No live requests or model scores.');
console.table(rows);
for(const variant of ['initial', 'revised']){
  const targetMissing=rows.filter(r=>r.target===null);
  console.log(variant, {
    hingeMatches: rows.filter(r=>r.target===r[variant]).length,
    total: rows.length,
    guessedWhenUndecided: targetMissing.filter(r=>r[variant]!==null).length,
    undecided:targetMissing.length,
    missedExplicitSide:rows.filter(r=>r.target!==null && r[variant]===null).length
  });
}
