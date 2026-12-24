const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v) => String(Math.round(v * 100) / 100);

/** Line colours follow common CAD layer colours. */
export const LAYERS = {
  outline: { color: '#16323D', width: 0.4 },
  hidden: { color: '#2C8A5B', width: 0.22, dash: '2.4 1.2' },
  center: { color: '#C8372D', width: 0.18, dash: '7 1.4 1.4 1.4' },
  thin: { color: '#16323D', width: 0.16 },
  dim: { color: '#1F5FBF', width: 0.16 },
  text: { color: '#16323D', width: 0 },
  // Comparison of two revisions
  same: { color: '#A9B8BE', width: 0.22 },
  removed: { color: '#C8372D', width: 0.4, dash: '1.8 1' },
  added: { color: '#1F5FBF', width: 0.45 },
  olddim: { color: '#C8372D', width: 0.16 },
  newdim: { color: '#1F5FBF', width: 0.16 },
};

export function toSvg(sheet) {
  const Y = (y) => n(sheet.h - y);
  const parts = [];
  for (const o of sheet.ops) {
    if (o.op === 'line') parts.push(`<line class="${o.layer}" x1="${n(o.x1)}" y1="${Y(o.y1)}" x2="${n(o.x2)}" y2="${Y(o.y2)}"/>`);
    else if (o.op === 'circle') parts.push(`<circle class="${o.layer}" cx="${n(o.cx)}" cy="${Y(o.cy)}" r="${n(o.r)}"/>`);
    else if (o.op === 'arrow') parts.push(`<polygon class="fill-${o.layer}" points="${o.points.map(([x, y]) => `${n(x)},${Y(y)}`).join(' ')}"/>`);
    else {
      const turn = o.rotate ? ` transform="rotate(${-o.rotate} ${n(o.x)} ${Y(o.y)})"` : '';
      parts.push(`<text class="fill-${o.layer}" x="${n(o.x)}" y="${Y(o.y)}" font-size="${n(o.size * 1.32)}" text-anchor="${o.anchor ?? 'start'}"${turn}>${esc(o.text)}</text>`);
    }
  }
  const css = Object.entries(LAYERS).map(([name, l]) => `.${name}{stroke:${l.color};stroke-width:${l.width};fill:none${l.dash ? `;stroke-dasharray:${l.dash}` : ''}}.fill-${name}{fill:${l.color}}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.w} ${sheet.h}" role="img" aria-label="${esc(sheet.title)}"><style>${css}text{font-family:"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif;font-weight:500}</style><rect width="${sheet.w}" height="${sheet.h}" fill="#FBFCFC"/>${parts.join('')}</svg>`;
}
