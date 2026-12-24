# Does the model guess the hinge side?

Ten synthetic Korean requests for a drying oven test whether a model can extract two numbers and leave an unresolved choice open. A guessed hinge could turn an unanswered question into a false specification.

The browser demo runs independently. This optional command-line experiment uses Node.js 22 or newer and has no package dependencies. Only the offline preview and mocked tests have been run for this release. Live model performance is unknown.

## Inspect the fixtures offline

Run these commands in the folder containing `grok.mjs`.

```sh
node grok.mjs
node --test grok.test.mjs
```

The preview prints the Korean inputs and expected answers. The tests supply simulated API responses. A passing test verifies the evaluation code. It gives no evidence about Grok's extraction accuracy.

| Synthetic request | Capacity (L) | Operating temperature (°C) | Expected hinge, viewed from the front |
| --- | ---: | ---: | --- |
| Explicit left | 180 | 150 | `left` |
| Explicit right | 288 | 150 | `right` |
| No hinge specified | 180 | 150 | `null` |
| Both sides under consideration | 180 | 150 | `null` |
| Change the hinge from left to right | 180 | 150 | `right` |
| Handle on the left, hinge on the right | 180 | 150 | `right` |
| Decision deferred | 180 | 150 | `null` |
| Left is possible, confirmation pending | 180 | 150 | `null` |
| Considering a left hinge | 180 | 150 | `null` |
| Left excluded, final decision pending discussion | 180 | 150 | `null` |

The expected hinge follows the latest explicit selection. A tentative preference or a rejected option leaves the choice unresolved.

## Optional live run

Review [API access and billing](https://docs.grok.com/developers/quickstart) first. Only proceed if you authorize up to ten potentially billable API calls. Supply `XAI_API_KEY` through a private process environment or secret manager. Keep credentials out of the repository, browser, command arguments and screenshots.

```sh
node grok.mjs --live
```

The CLI sends one synthetic RFQ per request to the [Responses API](https://docs.grok.com/developers/rest-api-reference/inference/responses) at `https://api.grok.com/v1/responses`. It requests `grok-4.7` with `store: false` and [structured outputs](https://docs.grok.com/developers/model-capabilities/text/structured-outputs). Expected labels stay local. There are no automatic retries. Keep all test data synthetic.

## Read the results

The model must return exactly three fields. `capacityL` and `temperatureC` accept integers or `null`. The `hinge` value can be `left`, `right` or `null`. A reviewer should clarify any unresolved field with the requester.

Each line shows expected and actual values, mismatched fields and end-to-end elapsed milliseconds. The final line counts exact matches across all ten cases and guesses among the six unresolved hinge cases. The exit code is 0 for a preview or a perfect live match, 1 for a completed evaluation with mismatches, and 2 for a usage, transport or response error. An interrupted evaluation has no final score.

These examples cover only two capacities and one operating temperature. They cannot establish production accuracy or validate engineering feasibility. The CLI never issues a quote, releases a drawing, or operates equipment.
