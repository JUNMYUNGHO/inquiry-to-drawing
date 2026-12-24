/** AutoCAD colour numbers: 7 = black or white, 3 = green, 1 = red, 5 = blue. */
const LAYERS = [
  ['OUTLINE', 7, 'CONTINUOUS'], ['HIDDEN', 3, 'HIDDEN'], ['CENTER', 1, 'CENTER'],
  ['THIN', 8, 'CONTINUOUS'], ['DIM', 5, 'CONTINUOUS'], ['TEXT', 7, 'CONTINUOUS'],
  ['SAME', 8, 'CONTINUOUS'], ['REMOVED', 1, 'HIDDEN'], ['ADDED', 5, 'CONTINUOUS'],
  ['OLDDIM', 1, 'CONTINUOUS'], ['NEWDIM', 5, 'CONTINUOUS'],
];

/** R12 text is ASCII: %%d is the degree sign, and \\U+XXXX carries any other letter, such as Hangul. */
const ascii = (s) => String(s)
  .replace(/ ?°/g, '%%d')
  .replace(/[^\x20-\x7e]/g, (ch) => `\\U+${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);
const num = (v) => String(Math.round(v * 1000) / 1000);

/**
 * DXF R12, the format nearly every CAD and laser-cutting program can open.
 * The sheet is enlarged by its scale, so the views measure at full size in millimetres.
 */
export function toDxf(sheet) {
  const k = sheet.scale;
  const out = [];
  const put = (...pairs) => { for (const p of pairs) out.push(p); };

  put(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, '0', 20, '0', 30, '0',
    9, '$EXTMAX', 10, num(sheet.w * k), 20, num(sheet.h * k), 30, '0', 0, 'ENDSEC');

  put(0, 'SECTION', 2, 'TABLES');
  put(0, 'TABLE', 2, 'LTYPE', 70, 3);
  put(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid', 72, 65, 73, 0, 40, '0.0');
  put(0, 'LTYPE', 2, 'HIDDEN', 70, 0, 3, 'Hidden', 72, 65, 73, 2, 40, num(3.6 * k), 49, num(2.4 * k), 49, num(-1.2 * k));
  put(0, 'LTYPE', 2, 'CENTER', 70, 0, 3, 'Center', 72, 65, 73, 4, 40, num(11.2 * k), 49, num(7 * k), 49, num(-1.4 * k), 49, num(1.4 * k), 49, num(-1.4 * k));
  put(0, 'ENDTAB');
  put(0, 'TABLE', 2, 'LAYER', 70, LAYERS.length);
  for (const [name, color, ltype] of LAYERS) put(0, 'LAYER', 2, name, 70, 0, 62, color, 6, ltype);
  put(0, 'ENDTAB');
  put(0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, '0.0', 41, '0.8', 50, '0.0', 71, 0, 42, '2.5', 3, 'txt', 4, '', 0, 'ENDTAB');
  put(0, 'ENDSEC');

  put(0, 'SECTION', 2, 'ENTITIES');
  const drawLine = (layer, x1, y1, x2, y2) => put(0, 'LINE', 8, layer, 10, num(x1 * k), 20, num(y1 * k), 30, '0', 11, num(x2 * k), 21, num(y2 * k), 31, '0');
  for (const o of sheet.ops) {
    const layer = o.layer.toUpperCase();
    if (o.op === 'line') drawLine(layer, o.x1, o.y1, o.x2, o.y2);
    else if (o.op === 'circle') put(0, 'CIRCLE', 8, layer, 10, num(o.cx * k), 20, num(o.cy * k), 30, '0', 40, num(o.r * k));
    else if (o.op === 'arrow') {
      const [a, b, c] = o.points;
      put(0, 'SOLID', 8, layer);
      [a, b, c, c].forEach(([x, y], i) => put(10 + i, num(x * k), 20 + i, num(y * k), 30 + i, '0'));
    } else {
      put(0, 'TEXT', 8, layer, 10, num(o.x * k), 20, num(o.y * k), 30, '0', 40, num(o.size * k), 1, ascii(o.text), 41, '0.8', 7, 'STANDARD');
      if (o.rotate) put(50, num(o.rotate));
      if (o.anchor === 'middle') put(72, 1, 11, num(o.x * k), 21, num(o.y * k), 31, '0');
    }
  }
  put(0, 'ENDSEC', 0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
