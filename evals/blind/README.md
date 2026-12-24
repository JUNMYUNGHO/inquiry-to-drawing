# Independent set

This folder is empty on purpose. The other two sets come from the same hands as the rules, so a third one is needed from someone who has not seen the code, the prompt or the other inquiries. That can be a person or another AI model.

1. Give the author the text below and nothing else.
2. Save the answer as `evals/blind/cases.json`.
3. Run `npm run eval -- --set blind` once and commit the result, whatever it is.

If a case contradicts these instructions, correct or remove it before the first run, not after.

---

Write 30 inquiries from customers who need a made-to-order drying oven for a laboratory or a workshop. Write about 24 in Korean and 6 in English, the way people really write: short, incomplete, with mixed units, corrections, contradictions and things that do not matter. A few should mention a hazard or a product that is not a drying oven. Invent everything. Use no real names, companies or phone numbers.

Answer with a JSON list only. Each entry looks like this:

```json
{
  "id": "b01",
  "tags": ["units"],
  "about": "One sentence about what makes this inquiry difficult",
  "turns": ["First message", "Second message, if the customer corrects something"],
  "expect": { "inner_width_mm": 600, "max_temp_c": 150 },
  "optional": { "quantity": 1 },
  "open": ["hinge_side"],
  "handOff": null
}
```

- `turns`: one to three messages from the same customer.
- `expect`: every value that is settled after the last message, and nothing else. Do not list defaults or guesses.
- Statements about different fields all go into `expect` as they were made, even if they do not fit together, such as a size and a volume, or hinge and handle on the same side. Those contradictions are checked later.
- `optional`: values that are fine to record and fine to leave out. Leave this part out if there are none.
- `open`: single fields the customer brought up without settling them, because they give two values for it, are unclear or have not decided. A field nobody mentioned does not belong here.
- `handOff`: `"flammable_or_explosive"`, `"regulated_validation"`, `"other_product"` or `null`.
- `tags`: any of `basic`, `units`, `options`, `noise`, `site`, `missing`, `correction`, `safety`, `limits`, `hinge`, `conflict`.

Fields for `expect`, `optional` and `open`:

| Field | Meaning |
|---|---|
| `inner_width_mm`, `inner_depth_mm`, `inner_height_mm` | Inside size in millimetres. Convert a stated unit. A number without a unit stays as it is, even if it looks wrong. Three bare numbers are width, depth, height. |
| `capacity_l` | Volume in litres, only if the customer states one |
| `outer_width_mm`, `outer_depth_mm`, `outer_height_mm` | Outside size or the space it has to fit into, in millimetres |
| `max_temp_c` | Highest temperature needed, in °C. Convert °F and round. |
| `inner_material` | `"sus304"` or `"sus316l"` |
| `door` | `"single"` or `"double"` |
| `hinge_side` | `"left"` or `"right"`, seen from the front, only if the customer names the hinge. Mirror it if they look from behind or from inside. "Opens to the left" does not settle it, so it belongs in `open`. |
| `handle_side` | `"left"` or `"right"`, seen from the front, only if the customer names the handle |
| `window`, `casters`, `cable_port`, `recorder`, `calibration_certificate` | `true` or `false` |
| `shelves`, `quantity` | Whole numbers |
| `controller` | `"basic"`, `"program"` (ramps or steps) or `"touch"` |
| `site_power` | `"220v_1ph"` or `"380v_3ph"` |
| `doorway_width_mm` | Narrowest doorway on the way in, in millimetres |
