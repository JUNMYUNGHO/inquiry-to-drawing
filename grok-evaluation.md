# When a customer corrects two dimensions

> 폭 500, 깊이 800, 높이 700, 110도
>
> 죄송해요, 폭이랑 깊이를 거꾸로 적었네요

“Width 500, depth 800, height 700, 110 degrees. Sorry, I wrote the width and depth the wrong way round.”

In case **h07**, the rules kept the first two numbers in their original positions. A drawing based on that reading would be 300 mm too narrow and 300 mm too deep. The Grok 4.7 API workflow recorded **800 mm wide and 500 mm deep**. Both readers kept the height and temperature.

[Open the demo](https://junmyungho.github.io/inquiry-to-drawing/) and choose **Test results → h07 → Show** to compare the saved specifications. This replay makes no API call.

## One run on 24 December 2026

| Measure | Offline rules | Grok 4.7 API |
|---|---:|---:|
| Exact inquiries out of 64 development cases | 64 | 64 |
| Exact inquiries out of 30 held-out cases | 23 | 30 |
| Required fields matched on the held-out set | 115 / 123 | 123 / 123 |
| Held-out inquiries with an unflagged error | 5 | 0 |
| Values chosen where the field had to stay open | 0 | 0 |
| Incorrect decisions to refer or proceed on the held-out set | 2 | 0 |

The held-out score is the more useful comparison. The development cases were available when I worked on the rules and prompt. The [30 held-out inquiries](evals/holdout/cases.json) were [locked](evals/holdout/lock.json) on 22 December. Both sets are synthetic and come from the same project. There was no independent author, production traffic or repeated sampling. A perfect result here gives no assurance that a real order is safe or correct.

## When leaving a field empty counts as correct

- **h09** gives heights of both 700 and 750 mm. Both readers kept the height open and recorded three shelves.
- **h19** says the hinge side is undecided. Both readers left it blank.
- **h28** explicitly places the hinge on the left when looking at the front. The rules recorded right. The API workflow recorded left.

The [full comparison](evals/results/compare.md) lists all seven disagreements, including the referral decision in h15. Every output is a draft for human review.

## What was measured

I sent 109 user messages across 94 separate inquiries through the [tool loop](agent/loop.js). The run used `grok-4.7`, low reasoning effort, `@grok/sdk` 0.2.17, 1,024 as the output token setting, storage off and no SDK retries. The model could record specifications, leave a field open or refer a request for review. The tool loop made 216 API requests in total. The first inquiry ran alone, then up to four ran concurrently. Median elapsed time per held-out inquiry was about 9.8 seconds in this run.

I used the same [scoring function](evals/score.js) for both workflows. A pass requires the right field values within each case's tolerance, the right open fields, no unsupported additions and a permitted referral decision. This checks the final structured record. It does not grade conversational prose, CAD tolerances, manufacturing suitability or the quality of a safety assessment.

## Check the saved results without a key

[Development outputs](evals/results/grok-dev.json) · [Held-out outputs](evals/results/grok-holdout.json) · [Scoring script](verify-records.mjs) · [Prompt](agent/prompt.js) · [Tool definitions](agent/tools.js)

Run from the repository root using Node.js 22.13 or later.

```sh
node verify-records.mjs
```

The script checks the held-out file hash, prompt and tool fingerprint, original inputs, saved fields, open field names and referral reasons. It recalculates the scores and checks the totals. The archive omits model prose and individual tool calls. The original tool error counter and timing cannot be verified independently. A new model run can produce different results.

The [earlier web test](web-trial.md) checked only five fields from one web response. Its score is separate from this evaluation.

## 한국어 요약

가상 주문제작 문의 94건을 같은 기준으로 비교했습니다. 개발용 64건은 두 방식이 모두 맞혔습니다. 별도로 보관한 30건은 오프라인 규칙이 23건, Grok 4.7 API를 사용한 방식이 30건을 맞혔습니다. 고객이 폭과 깊이를 반대로 적었다고 정정한 사례에서 규칙은 원래 치수를 유지했고 Grok은 폭 800mm, 깊이 500mm로 바로잡았습니다.

평가 대상은 최종 사양, 미확정 항목, 담당자 검토 여부입니다. 실제 고객 주문이나 도면 제작 적합성을 검증한 결과로 해석할 수 없습니다. 브라우저 데모에서는 유료 호출 없이 두 방식을 비교할 수 있습니다.
