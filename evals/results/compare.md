# Offline demo reader and Grok API, side by side

Both readers get the same inquiries and the same scoring. Grok API results were recorded with `grok-4.7`, reasoning effort `low`, on 2026-12-24. One run on synthetic data. [Check the saved fields and scoring method](../../grok-evaluation.md).

## Development set

| | Offline demo reader | Grok API |
|---|---|---|
| Inquiries read without any mistake | 64 of 64 (100%) | 64 of 64 (100%) |
| Spec fields recorded correctly | 268 of 268 (100%) | 268 of 268 (100%) |
| Fields recorded that the customer never stated | 0 | 0 |
| Chose a value instead of asking | 0 | 0 |
| Wrong hand-off decisions | 0 | 0 |
| Inquiries with an error the demo did not flag | 0 | 0 |
| Median time per inquiry | under 0.1 s | 8.6 s |

By topic:

| | Offline demo reader | Grok API |
|---|---|---|
| basic | 1 of 1 | 1 of 1 |
| conflict | 8 of 8 | 8 of 8 |
| correction | 13 of 13 | 13 of 13 |
| hinge | 10 of 10 | 10 of 10 |
| limits | 2 of 2 | 2 of 2 |
| missing | 4 of 4 | 4 of 4 |
| noise | 5 of 5 | 5 of 5 |
| options | 8 of 8 | 8 of 8 |
| safety | 6 of 6 | 6 of 6 |
| site | 5 of 5 | 5 of 5 |
| units | 9 of 9 | 9 of 9 |

## Held-out set

| | Offline demo reader | Grok API |
|---|---|---|
| Inquiries read without any mistake | 23 of 30 (77%) | 30 of 30 (100%) |
| Spec fields recorded correctly | 115 of 123 (93%) | 123 of 123 (100%) |
| Fields recorded that the customer never stated | 0 | 0 |
| Chose a value instead of asking | 0 | 0 |
| Wrong hand-off decisions | 2 | 0 |
| Inquiries with an error the demo did not flag | 5 | 0 |
| Median time per inquiry | under 0.1 s | 9.8 s |

By topic:

| | Offline demo reader | Grok API |
|---|---|---|
| conflict | 3 of 3 | 3 of 3 |
| correction | 4 of 5 | 5 of 5 |
| hinge | 7 of 8 | 8 of 8 |
| missing | 1 of 2 | 2 of 2 |
| noise | 3 of 3 | 3 of 3 |
| options | 1 of 3 | 3 of 3 |
| safety | 4 of 5 | 5 of 5 |
| site | 3 of 3 | 3 of 3 |
| units | 5 of 7 | 7 of 7 |

Only the offline reader got these wrong:

- **h07** (Two sides were swapped): `inner_width_mm` should be `800`, got `500`; `inner_depth_mm` should be `500`, got `800`.
- **h15** (Metal powder, a dust hazard nobody names): hand-off should be `flammable_or_explosive`, got `none`.
- **h18** (Three options in everyday words): `cable_port` should be `true`, got `null`.
- **h26** (The order of the three numbers is spelled out): `max_temp_c` should be `150`, got `null`. The page would ask or an engineer would look at it.
- **h27** (The order is spelled out in Korean): `inner_depth_mm` should be `550`, got `800`; `inner_height_mm` should be `800`, got `550`.
- **h28** (Two viewpoints are named, one of them ruled out): `hinge_side` should be `left`, got `right`.
- **h30** (A comparison is not a size): `max_temp_c` should be `80`, got `null`; hand-off should be `none`, got `other_product`. The page would ask or an engineer would look at it.
