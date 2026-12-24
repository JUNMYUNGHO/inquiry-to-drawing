# Inquiry to drawing

**[Grok web experiment · 30 fictional inquiries](web-trial.md)** — When a customer specifies the handle, should a drawing assume a hinge position? The web response caught five errors but filled three fields that should have stayed blank. The write-up includes the original response and a local scoring script.

A customer wants a 300 L drying oven with an interior measuring 600 × 500 × 700 mm. Those dimensions give 210 L. Which requirement should the drawing follow?

Try a Korean or English request, answer follow-up questions and compare two draft drawings. **These examples are synthetic. Never fabricate from the output.**

The offline rules passed 64 of 64 development cases and 23 of 30 held-out cases. Five of the seven errors went unflagged. The [hinge review](hinge-review/README.md) is a separate experiment with ten examples. Its results are counted separately.

[Open the demo](https://junmyungho.github.io/inquiry-to-drawing/) · [All test results](evals/results/compare.md) · [한국어](README.ko.md)

![The page: a customer message on the left, the drawing it produced on the right, and a question about the missing hinge side below](docs/page.png)

The demo runs offline with fixed rules and needs no account or key. Support for the Grok API is prepared, but **the Grok API has not been called yet**. The section [Grok: status and plans](#grok-status-and-plans) says what exists and what does not.

## The manufacturing problem

Made-to-order equipment starts with a message like this one:

> 내부 600x500x700이고 300리터는 되어야 합니다. 100도, 문은 왼쪽으로 열리게요.
>
> *Inside 600x500x700, and it has to hold 300 litres. 100 degrees, and the door should open to the left.*

The requested volume exceeds the volume implied by the dimensions. "Opens to the left" does not say on which side the hinge is. Someone who picks an answer and moves on gets a drawing that looks right, and the mistake may only surface when the steel is cut or the door opens against a wall.

The aim is to keep guesses off the drawing.

I work at Kukje Engineering, a Korean maker of laboratory equipment. This is my own project and not a company product. Every limit, price and inquiry in it is invented. It contains no company data, no customer data and no real drawings.

## How it works

```mermaid
flowchart LR
  M[Customer message] --> O[Offline demo reader<br>fixed rules]
  M -.->|prepared, off by default| G[Grok API<br>function calling]
  O --> C[What was said<br>set_spec, leave_open, hand_off]
  G -.-> C
  C --> E[Rules check units,<br>conflicts and limits]
  E -->|question| M
  E --> D[Drawing, comparison,<br>cut list, quote draft]
  D --> A[A person approves]
```

The reader only records what the customer said, through three calls: `set_spec` for a stated value, `leave_open` for something the words do not settle, and `hand_off` for an inquiry that needs an engineer. Everything after that is ordinary code in [`engine/`](engine) and the same for both readers.

| Check | Message | What happens |
|---|---|---|
| Unspecified hinge side | "600x500x700, 150 degrees" | The drawing shows no hinge and says so. Approval stays blocked until the customer answers. |
| The handle is not the hinge | "Handle on the right", then "hinge on the right as well" | Both statements are kept and the page asks, because on a single door they are on opposite sides. |
| Corrections | "900 high, not 700", "10 cm lower" | Only that value changes, and the drawing gets a new number and revision. |
| Mixed units | "60cm x 500 x 0.7m" | Read as 600 × 500 × 700 mm. |
| A likely wrong unit | "600x500x70" | "Did you mean 700 mm?" The number is not converted silently. |
| Contradictions | Size against volume, inside against outside, two values for one side | Both statements are shown, and the customer decides which one counts. |
| Missing items | No size, temperature, hinge side, or power supply for a large heater | The reply asks one question at a time, the most important one first. |
| Before and after | Any two revisions | One sheet with the old lines in red, the new ones in blue and the rest in grey, and a table of what changed. |

![Two revisions on one sheet: the old outline in dashed red, the new one in blue, unchanged parts in grey, and a list of the changed values](docs/compare.png)

Three decisions behind it:

- **What was said and what a rule made of it are kept apart.** A window that the hottest class cannot have stays on record as a request and shows up as a correction.
- **The tool schema has no size limits, on purpose.** The API [enforces numeric bounds](https://docs.grok.com/developers/model-capabilities/text/structured-outputs) while the model writes. With a maximum in the schema, a request for a 2-metre oven could quietly become the largest standard size. Without it the real number arrives, the rules refuse it, and the customer hears why.
- **The picture and the CAD file are drawn from one list of lines.** A test counts them in both.

## Try the demo

[Jump to the 210 L versus 300 L example](https://junmyungho.github.io/inquiry-to-drawing/#volume) · [Try the separate hinge experiment](https://junmyungho.github.io/inquiry-to-drawing/hinge-review/)

[Open the page](https://junmyungho.github.io/inquiry-to-drawing/). An example is already loaded, and nothing you type leaves your browser.

1. The first message does not say where the hinge is. Answer with one of the two buttons, or press **Read message** to send the customer's next message.
2. Open **Compare** to see both revisions on one sheet.
3. Choose another example, or write your own message in Korean or English.
4. Settle the points marked in red, enter a name and approve. Then the drawing can be downloaded as DXF or SVG and the cut list as CSV.
5. **Test results** lists every inquiry that was misread. **Show** loads it into the page.

For the offline demo alone, run `node server.js` with Node.js 22.13 or later and open http://127.0.0.1:3000. To install the SDK and run the full suite, use the following commands.

```bash
npm ci
npm start        # http://127.0.0.1:3000
npm test         # needs no key and calls nothing
npm run eval     # reads the development set again with the offline reader
```

## Grok: status and plans

**Status: prepared, not in use.** This project has not sent a single request to the Grok API. What exists is the code for it: function calling with the three calls above through the SDK, with test cases that supply scripted answers.

The two modes cannot be mixed up. Grok API mode stays off unless the server has a key and `ALLOW_PAID_CALLS=yes`. The offline browser demo runs without the SDK. Keep any live evaluation on a private machine.

**Next: one comparison under equal conditions.** Both readers get the same inquiries and the same scoring. The result will be published here, whatever it is.

```bash
npm run eval -- --reader grok --set dev                      # shows the expected cost and stops
npm run eval -- --reader grok --set dev --approve-usd 2      # estimate checked between cases, actual spend may exceed this amount
npm run eval -- --reader grok --set holdout --approve-usd 1
```

Three questions decide whether Grok earns a place in this workflow:

1. Can it read the held-out inquiries that the rules get wrong, such as "sorry, I wrote width and depth the wrong way round"?
2. Does it leave a field open when it should? A reader that guesses more fluently would be worse than the rules.
3. How much reasoning effort is worth its price per inquiry?

If the answers are good, the next step is to read a hand sketch or a photo of an old unit into the same spec, with the same checks behind it. I plan to build that step with Grok Build, so its work will show in the history of this repository.

## Test results and failure cases

<!-- results:start -->
| Inquiries read without any mistake | Offline demo reader | Grok API |
|---|---|---|
| Development set | 64 of 64 (100%) | not run yet |
| Held-out set | 23 of 30 (77%) | not run yet |
<!-- results:end -->

An inquiry only counts if every field, every open point and the hand-off decision are right.

- **Development set, 64 inquiries.** The first 32 tested the basics. Another 32 were added for the checks above. The offline rules were written with this set in view, so a full score only shows that they do what they were told to do.
- **Held-out set, 30 inquiries.** Written and locked with a checksum before the offline reader existed, and first read when the rules were finished. This is the number to look at. No rule has been changed because of it.
- **Both sets are invented and come from the same hands as the rules.** The held-out set is separate, but not independent. [`evals/blind`](evals/blind) explains how someone who has not seen the code can write a third set.

The offline reader gets these seven held-out inquiries wrong:

| | The customer writes | What went wrong | Flagged by the demo? |
|---|---|---|---|
| h07 | "Sorry, I wrote width and depth the wrong way round" | The swap was ignored | No |
| h15 | "I want to dry aluminium powder. Is that all right?" | Not recognised as a dust hazard | No |
| h18 | "A touchscreen and a hole for the sensor cable" | The cable port was left out | No |
| h27 | "In the order width x height x depth: 650x800x550" | Read as width x depth x height | No |
| h28 | "Seen from the front, not from inside, the hinge is on the left" | The hinge ended up on the right | No |
| h26 | "600 x 900 x 500 mm (W x H x D), max 150 C, no window" | The temperature was lost | Yes, the page asks for it |
| h30 | "About the size of a fridge, around 80 degrees" | Taken for an inquiry about a fridge | Yes, an engineer gets it |

Five of the seven errors went unflagged. A safety issue and a reversed hinge are among them. The baseline is frozen so that the held-out cases remain separate from development.

In both sets the reader never chose a value that the customer had left open. An automated test also feeds it 1,500 random messages and checks that it never records a hinge side unless the message names the hinge.

## Limits and what comes next

- **It is a demo.** No customer has used it. Do not build anything from its output.
- **One product.** It knows a forced-convection drying oven and nothing else.
- **The offline reader is a set of rules, not a language model.** It knows the words it was given.
- **The hazard check is a list of words.** h15 shows what that misses. It cannot replace a safety review.
- **The drawing is an outline for approval.** It has no tolerances, weld symbols or bending allowances.

In this order:

1. Run the comparison with Grok described above.
2. Get a third set of inquiries from someone who has not seen the code.
3. Show the customer a small labelled picture with every reply. A swapped depth or a hinge on the wrong side is easy to miss in a sentence and hard to miss in a picture.
4. Add flat patterns with bending allowances to the cut list.

---

AI coding agents wrote most of the code and the test inquiries under my direction. MIT licence.
