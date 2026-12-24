# Notes for coding agents

Run `npm test` before every commit. The tests need no API key and never call Grok.

**Never spend money or publish without the owner's word.** A Grok run needs `--approve-usd`, and the server needs `ALLOW_PAID_CALLS=yes`. Do not set either on your own.

## Code
- `engine/` and `reader/` have no dependencies and run in the browser and in Node. Keep it that way.
- Numbers come from `engine/`, never from the prompt. If a rule changes, change `engine/spec.js` or `engine/catalog.js` and add a test.
- A new spec field goes into `engine/fields.js` only. The tool schema, the form and the scorer read it from there.
- The hinge side is stated, follows from the handle, or stays open. No code may choose it.
- Do not add minimum or maximum values to the tool schema. `agent/tools.js` explains why, and a test checks it.
- `catalog.js` holds invented values in invented credits. Never add real limits, prices, customer names or drawings.

## Evals
- `evals/holdout` is locked. Do not change a rule or the prompt because of a case in it, and do not edit the file.
- After a change to a reader, run `npm run eval` for both sets and commit the results, better or worse.
- Every held-out failure stays listed in the README.

## Words
- As long as `evals/results` holds no `grok-*.json`, nothing may say that Grok is in use. A test checks the README and the page.
