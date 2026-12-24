import { BUILD } from './catalog.js';

/**
 * Cut list and build steps that follow from the spec.
 * Panel sizes are flat sizes before bending allowances, which depend on your press brake.
 */
export function workOrder({ spec, derived }) {
  const { inner_width_mm: w, inner_depth_mm: d, inner_height_mm: h } = spec;
  const { outer, wall, legs, leaves } = derived;
  const shellDepth = outer.d - BUILD.doorThickness;
  const shellHeight = outer.h - legs;
  const doorHeight = h + 2 * wall;
  const inner = spec.inner_material === 'sus316l' ? 'SUS316L 1.2t' : 'SUS304 1.2t';
  const steel = 'Coated steel 1.2t';
  const n = spec.quantity;

  const panels = [
    ['Inside, left and right', inner, d, h, 2],
    ['Inside, top and bottom', inner, w, d, 2],
    ['Inside, back with fan opening', inner, w, h, 1],
    ['Shell, left and right', steel, shellDepth, shellHeight, 2],
    ['Shell, top and bottom', steel, outer.w, shellDepth, 2],
    ['Shell, back', steel, outer.w, shellHeight, 1],
    ['Control panel front', steel, outer.w, BUILD.controlPanel, 1],
    ['Door, outside skin', steel, Math.round(outer.w / leaves), doorHeight, leaves],
    ['Door, inside skin', inner, Math.round(w / leaves), h, leaves],
    ['Shelf', 'SUS304 perforated 1.5t', w - 20, d - 30, spec.shelves],
  ]
    .filter(([, , , , qty]) => qty > 0)
    .map(([part, material, a, b, qty]) => ({ part, material, a, b, qty: qty * n, areaM2: (a * b * qty * n) / 1e6 }));

  const envelope = (outer.w * (shellDepth) * doorHeight) / 1e9;
  const chamber = (w * (d + BUILD.rearDuct) * h) / 1e9;
  const insulationM3 = Math.max(0, envelope - chamber) * n;

  const steps = [
    'Cut and bend the panels in the cut list.',
    'Weld the inside chamber and check it for square.',
    `Fit ${wall} mm of insulation between the chamber and the shell.`,
    `Mount the rear fan, the duct and a ${derived.heaterKw} kW heater.`,
    `Hang the ${{ both: 'double door', left: 'door with its hinge on the left', right: 'door with its hinge on the right' }[spec.hinge_side] ?? 'door (hinge side not confirmed)'}${spec.window ? ', fit its window' : ''} and check the seal.`,
    `Wire the ${spec.controller} controller for ${derived.power === '380v_3ph' ? '380 V three-phase' : '220 V single-phase'}.`,
    `Run to ${spec.temp_class_c} °C and record how evenly the chamber heats.`,
    'Check insulation resistance and earth, then sign off.',
  ];
  return { panels, insulationM3, steps, quantity: n };
}
