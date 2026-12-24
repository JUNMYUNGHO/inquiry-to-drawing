# Oven Review

[Open this experiment](https://junmyungho.github.io/inquiry-to-drawing/hinge-review/) · [Main project](../README.md)

This is a separate rule experiment. Its ten examples are excluded from the main 94-case report.

> “경첩은 왼쪽으로 할지 고민 중입니다.”
>
> “I'm considering a left hinge.”

**Should the drawing put the holes on the left?** The customer hasn't decided. The right next step is to ask.

I build automation tools for my own work. While rebuilding a Korean lab equipment manufacturer's website, I prototyped a 3D drying oven configurator. Moving the hinge changes the hole pattern, handle placement and parts list. This smaller, bilingual experiment shows how a sentence can become a wrong drawing. I developed it with AI coding assistance using synthetic requests.

## Try it in 30 seconds

Download and open [index.html](./index.html) in a browser. Everything on the page runs locally. Select **EN** or **한국어**.

1. **09 · Still deciding** opens first. The original rules choose left. The revision keeps the hinge undecided and drafts a question.
2. **Preview Right** to move the hardware. The customer’s answer remains unknown. Choose **As written** to clear the preview.
3. **05 · Revised order** changes left to right. **06 · Handle vs. hinge** names two different parts. Both explicitly specify a right hinge.
4. **02 · Oversized oven** routes a 288 L request to engineering review. **Save JSON** exports the parsed fields, review and preview separately. The raw message stays out of the export.

## What changed

The initial rules looked for a single side in each inquiry. That failed in two ways. They treated an option as an instruction, and they missed explicit choices when both sides were mentioned. The revised rules check for tentative language, explicit corrections and named hardware.

| Hinge decision on the same synthetic examples | Original rules | Revised rules |
| --- | ---: | ---: |
| Matches the expected choice, including unknown | 5 of 10 | 10 of 10 |
| Invents a side when no choice is final | 3 of 6 | 0 of 6 |
| Fails to extract an explicit choice | 2 of 4 | 0 of 4 |

These are development examples used to revise the rules. They do not estimate performance on unseen requests. All results above are from local rules. **Grok performance has yet to be measured.**

### Reproduce offline

Use Node.js 22 or newer. There are no external packages.

```sh
node compare.mjs
node --test rules.test.mjs grok.test.mjs
```

The comparison runs both versions from the browser code. The tests check all ten fixtures, preview isolation, review thresholds and the API evaluator with simulated replies. Separate regression checks cover feasibility questions, negative instructions, unrelated mentions of a side, and grouped numbers. For example, 1,180 L must retain all four digits and go to engineering review. These checks are outside the ten examples in the table.

## Next experiment with Grok

I want to test how well the Grok API distinguishes a preference from a confirmed instruction in Korean. The [separate evaluation script](./GROK.md) requests capacity, operating temperature and hinge side in structured JSON. It counts unsupported choices separately. Live execution is opt-in and can incur charges.

For a fairer comparison I would freeze both approaches before evaluating fresh, independently labeled examples. I'd report the input, expected and actual output, model and latency for any reproducible failure. I'd use Grok Build for regression tests, Grok Bot to organize open questions for human approval, and Grok through Ultra to draft Korean and English FAQs from approved specs.

## Limits

Only positive whole numbers with explicit units and a narrow range of Korean or English phrasing are supported. The revised parser accepts standard comma grouping such as 1,180 L. It may ask unnecessary questions when a phrase such as “possible” refers to delivery. Multi-message changes, negation and unusual wording can still fail. The 250 L and 180°C thresholds are illustrative. The sketch has no manufacturing dimensions. This prototype cannot issue quotes, send replies, release drawings or control equipment.

## 한국어 안내

‘09 고민 중’은 고객이 왼쪽을 언급했지만 결정은 미룬 사례입니다. 처음 만든 규칙과 수정한 규칙의 판정을 비교한 다음 오른쪽 경첩을 미리 보세요. 도면과 부품 위치만 바뀌고 고객의 선택은 미확정으로 남습니다.

열 건 모두 개발에 사용한 가상 문의입니다. 표는 두 가지 로컬 규칙으로 경첩 방향을 판정한 결과입니다. 실제 Grok 성능과 현장 정확도는 아직 측정하지 않았습니다.
