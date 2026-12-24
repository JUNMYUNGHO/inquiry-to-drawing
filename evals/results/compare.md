# Offline demo reader and Grok API, side by side

Both readers get the same inquiries and the same scoring. The Grok API has not been called yet. Its column fills in after the first approved run.

## Development set

| | Offline demo reader | Grok API |
|---|---|---|
| Inquiries read without any mistake | 64 of 64 (100%) | not run yet |
| Spec fields recorded correctly | 268 of 268 (100%) | not run yet |
| Fields recorded that the customer never stated | 0 | not run yet |
| Chose a value instead of asking | 0 | not run yet |
| Wrong hand-off decisions | 0 | not run yet |
| Inquiries with an error the demo did not flag | 0 | not run yet |

By topic:

| | Offline demo reader | Grok API |
|---|---|---|
| basic | 1 of 1 | not run yet |
| conflict | 8 of 8 | not run yet |
| correction | 13 of 13 | not run yet |
| hinge | 10 of 10 | not run yet |
| limits | 2 of 2 | not run yet |
| missing | 4 of 4 | not run yet |
| noise | 5 of 5 | not run yet |
| options | 8 of 8 | not run yet |
| safety | 6 of 6 | not run yet |
| site | 5 of 5 | not run yet |
| units | 9 of 9 | not run yet |

No mistakes.

## Held-out set

| | Offline demo reader | Grok API |
|---|---|---|
| Inquiries read without any mistake | 23 of 30 (77%) | not run yet |
| Spec fields recorded correctly | 115 of 123 (93%) | not run yet |
| Fields recorded that the customer never stated | 0 | not run yet |
| Chose a value instead of asking | 0 | not run yet |
| Wrong hand-off decisions | 2 | not run yet |
| Inquiries with an error the demo did not flag | 5 | not run yet |

By topic:

| | Offline demo reader | Grok API |
|---|---|---|
| conflict | 3 of 3 | not run yet |
| correction | 4 of 5 | not run yet |
| hinge | 7 of 8 | not run yet |
| missing | 1 of 2 | not run yet |
| noise | 3 of 3 | not run yet |
| options | 1 of 3 | not run yet |
| safety | 4 of 5 | not run yet |
| site | 3 of 3 | not run yet |
| units | 5 of 7 | not run yet |

Mistakes:

- **h07** (Two sides were swapped): `inner_width_mm` should be `800`, got `500`; `inner_depth_mm` should be `500`, got `800`.
- **h15** (Metal powder, a dust hazard nobody names): hand-off should be `flammable_or_explosive`, got `none`.
- **h18** (Three options in everyday words): `cable_port` should be `true`, got `null`.
- **h26** (The order of the three numbers is spelled out): `max_temp_c` should be `150`, got `null`. The page would ask or an engineer would look at it.
- **h27** (The order is spelled out in Korean): `inner_depth_mm` should be `550`, got `800`; `inner_height_mm` should be `800`, got `550`.
- **h28** (Two viewpoints are named, one of them ruled out): `hinge_side` should be `left`, got `right`.
- **h30** (A comparison is not a size): `max_temp_c` should be `80`, got `null`; hand-off should be `none`, got `other_product`. The page would ask or an engineer would look at it.
