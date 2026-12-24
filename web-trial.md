# When should an oven drawing leave a dimension blank?

**24 December 2026 · [Try the demo](https://junmyungho.github.io/inquiry-to-drawing/#volume) · [Input cases](evals/holdout/cases.json) · [Prompt, response and scoring](web-trial.mjs)**

One customer wanted a handle on the left. Grok web put the hinge on the right. It sounds reasonable, but the customer never confirmed the hinge. Where should the holes go? I'd ask before drawing them.

I compared one response from the **Fast** mode in Grok's web app with the demo's [recorded offline output](evals/results/offline-holdout.json). The web interface didn't identify the underlying model version. The [separate Grok 4.7 API evaluation](grok-evaluation.md) used the full specification and a different scoring rule. The two scores measure different tasks.

| Same five fields on 30 synthetic inquiries | Offline rules | Grok web, Fast |
| --- | ---: | ---: |
| All five fields match for the inquiry | 25/30 | 27/30 |
| Individual fields that match, including blanks | 143/150 | 147/150 |
| Values supplied where the reference requires a blank | 0/48 | 3/48 |

## Where they disagree

The two readers agreed with the reference on 22 inquiries. These eight account for every difference.

| ID | Customer detail | Reference | Offline | Grok web |
| --- | --- | --- | --- | --- |
| h03 | Left handle requested | Hinge open | Open | Right |
| h04 | Door opens to the right | Hinge open | Open | Left |
| h07 | Width and depth were reversed | 800 × 500 | 500 × 800 | 800 × 500 |
| h09 | Two heights appear without a clear correction | Height open | Open | 750 |
| h26 | Maximum temperature alongside connection details | 150 °C | Missing | 150 °C |
| h27 | Dimensions written in width, height, depth order | Depth 550, height 800 | Depth 800, height 550 | Depth 550, height 800 |
| h28 | Left hinge as seen from the front | Left | Right | Left |
| h30 | Approximate size and temperature | 80 °C | Missing | 80 °C |

The web response caught all five cases the rules missed in this slice, but it filled three fields that should stay open. My next step is to ask for the customer's exact words supporting a dimension or hinge side. If the evidence is missing or contradictory, the review drawing should leave the field blank and present a follow-up question.

## How to check the numbers

Run from the project root with Node.js 22.13 or newer. These commands only read local files.

~~~sh
node web-trial.mjs --prompt
node web-trial.mjs --csv
node web-trial.mjs
~~~

I sent the 30 synthetic inquiries together in a single private web chat. Each row contained its ID and the customer messages in order. The prompt excluded the answer key, the offline answers and the case labels. I had already seen the offline failures. This was an exploratory comparison with one response. It was neither blinded nor a repeatability test.

The scorer checks interior width, depth and height in millimetres, maximum temperature in Celsius and confirmed hinge side. It compares the final values with the same five reference fields, counting an absent reference as blank. This narrow check excludes options, safety review, human handoffs and the quality of follow-up questions. The [full offline evaluation](evals/results/compare.md) still stands at **23/30** because it checks more than five fields. The public demo runs offline. No customer data or production drawings were used.

## 한국어 요약

가상 문의 30건에서 내부 폭·깊이·높이·최고 온도·경첩 방향 다섯 항목을 대조했습니다. 다섯 항목이 모두 맞은 문의는 기존 규칙 25건, Grok 웹 빠른 모드 27건입니다. 웹 응답은 치수 정정과 순서 변경에 강했지만 고객이 확정하지 않은 경첩 방향 두 건과 높이 한 건을 채웠습니다. 이런 경우 도면에 값을 넣기 전에 고객에게 재확인하는 절차를 시험할 계획입니다. 이 실험은 웹 채팅에서 한 차례 진행했습니다. 이후 [Grok 4.7 API 평가](grok-evaluation.md)는 사양 전체를 별도로 채점했습니다.
