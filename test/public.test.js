import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';

/** Everything in this folder is meant to be public, so the tests read all of it. */
const root = new URL('../', import.meta.url);
const SKIP = new Set(['node_modules', '.git', 'package-lock.json', 'public.test.js', '.env', '.vercel', '_site']);
const TEXT = /\.(js|mjs|json|md|html|css|yml|example)$|^(LICENSE|\.gitignore)$/;

async function* files(dir = root) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) yield* files(url);
    else if (TEXT.test(entry.name)) yield { name: url.pathname.slice(root.pathname.length), text: await readFile(url, 'utf8') };
  }
}
const all = [];
for await (const f of files()) all.push(f);

test('no company plans, costs, sales figures, contact details or keys', () => {
  const banned = {
    'internal plan': /로드맵|(단기|중기|장기)\s*(목표|과제|계획)|생산\s*연동|리뉴얼|roadmap|rebuild(ing)? the (store|shop)/i,
    'cost or sales data': /원가|마진|영업이익|매출|거래처|단가표|₩\s?\d|\d[\d,]*\s?원(?![가-힣])|\bKRW\b/,
    'phone number': /\b0(2|[3-6]\d|10|70)[-. ]\d{3,4}[-. ]\d{4}\b/,
    'e-mail address': /[\w.+-]+@(?!users\.noreply\.github\.com)[\w-]+\.[a-z]{2,}(?![\w/])/i,
    'secret key': /\b(xai|sk|ghp|github_pat)[-_][A-Za-z0-9]{16,}/,
    'path of a private machine': /\/(home|Users|root|mnt)\/\w+/,
  };
  const found = [];
  for (const { name, text } of all) {
    for (const [what, pattern] of Object.entries(banned)) {
      const hit = text.match(pattern)?.[0];
      // The reader is tested with a made-up phone number, to check that it is not taken for a size.
      if (hit && !/^010-?(1234-?5678|0000-?0000)$/.test(hit)) found.push(`${name}: ${what}, "${hit}"`);
    }
  }
  assert.deepEqual(found, []);
});

test('nothing says that the Grok API is in use before a real run is recorded', async () => {
  const recorded = (await readdir(new URL('evals/results/', root))).some((f) => f.startsWith('grok-'));
  if (recorded) return;
  const claim = /(powered by|built (with|on)|runs on|uses|using|calls) (the )?Grok|Grok (reads|turns|fills|records|understands|extracts|handles|writes)|Grok(이|을|으로|가) .{0,12}(읽어|읽고|사용해|사용하고 있|활용해|활용하고 있)/i;
  const found = all.filter((f) => /\.(md|html)$/.test(f.name) || ['package.json', 'app/ui.js', 'app/examples.js'].includes(f.name))
    .flatMap(({ name, text }) => text.split('\n').filter((l) => claim.test(l)).map((l) => `${name}: ${l.trim()}`));
  assert.deepEqual(found, []);
  const readme = all.find((f) => f.name === 'README.md').text;
  assert.match(readme, /has not been called/);
});
