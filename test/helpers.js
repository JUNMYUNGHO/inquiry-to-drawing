export const size = (w, d, h) => ({ inner_width_mm: w, inner_depth_mm: d, inner_height_mm: h });

/** Read several messages in a row with the offline reader. */
export function converse(readOffline, ...messages) {
  let out = {};
  for (const message of messages) out = readOffline({ message, raw: out.raw, open: out.open, handOff: out.handOff });
  return out;
}
