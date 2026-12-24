/**
 * One list of spec fields. The tool schema Grok will see, the form on the page and the
 * eval scorer are all built from it, so a new field is added in one place.
 *
 * `describe` is written for a model. `label` and `ko` are written for people.
 */
const SIDES = { left: 'Left', right: 'Right' };

export const FIELDS = [
  { key: 'inner_width_mm', label: 'Inside width', ko: '내부 폭', type: 'integer', unit: 'mm',
    describe: 'Inside width (가로, 폭) in millimetres. Convert a stated unit first: 60 cm is 600. Without a unit, send the number as written.' },
  { key: 'inner_depth_mm', label: 'Inside depth', ko: '내부 깊이', type: 'integer', unit: 'mm',
    describe: 'Inside depth (세로, 깊이) in millimetres.' },
  { key: 'inner_height_mm', label: 'Inside height', ko: '내부 높이', type: 'integer', unit: 'mm',
    describe: 'Inside height (높이) in millimetres.' },
  { key: 'capacity_l', label: 'Volume', ko: '용량', type: 'number', unit: 'L',
    describe: 'Inside volume in litres, when the customer states one. Never work it out from the dimensions.' },
  { key: 'outer_width_mm', label: 'Outside width limit', ko: '외형 폭 한도', type: 'integer', unit: 'mm',
    describe: 'Outside width (외형, 외부) the customer asks for, or the width of the space the unit has to stand in, in millimetres. Never put it into the inside size.' },
  { key: 'outer_depth_mm', label: 'Outside depth limit', ko: '외형 깊이 한도', type: 'integer', unit: 'mm',
    describe: 'Outside depth, or depth of the space, in millimetres.' },
  { key: 'outer_height_mm', label: 'Outside height limit', ko: '외형 높이 한도', type: 'integer', unit: 'mm',
    describe: 'Outside height, or height of the space, in millimetres.' },
  { key: 'max_temp_c', label: 'Highest temperature', ko: '최고 사용 온도', type: 'number', unit: '°C',
    describe: 'Highest working temperature the customer needs, in °C, exactly as stated. Do not round it up to a product class. Room temperature and accuracy figures do not count.' },
  { key: 'inner_material', label: 'Inside material', ko: '내부 재질', type: 'enum',
    options: { sus304: 'SUS304', sus316l: 'SUS316L' },
    describe: 'Stainless grade of the inside chamber.' },
  { key: 'door', label: 'Door', ko: '도어', type: 'enum', options: { single: 'Single', double: 'Double' }, koOptions: { single: '단문', double: '양문' },
    describe: 'Door type (단문 = single, 양문 = double).' },
  { key: 'hinge_side', label: 'Hinge side', ko: '경첩 방향', type: 'enum', options: SIDES, koOptions: { left: '왼쪽', right: '오른쪽' },
    describe: 'Side of the hinge (경첩, 힌지), seen from the front. Set it only when the customer names the hinge. Never work it out from the handle or from the direction the door opens.' },
  { key: 'handle_side', label: 'Handle side', ko: '손잡이 방향', type: 'enum', options: SIDES, koOptions: { left: '왼쪽', right: '오른쪽' },
    describe: 'Side of the handle (손잡이), seen from the front. Set it only when the customer names the handle.' },
  { key: 'window', label: 'Window in the door', ko: '관찰창', type: 'boolean',
    describe: 'True when the customer wants to see inside through the door, false when they say they do not.' },
  { key: 'shelves', label: 'Shelves', ko: '선반', type: 'integer', koUnit: '단',
    describe: 'Number of shelves (단).' },
  { key: 'controller', label: 'Controller', ko: '컨트롤러', type: 'enum',
    options: { basic: 'Digital', program: 'Program', touch: 'Touchscreen' }, koOptions: { basic: '디지털', program: '프로그램', touch: '터치스크린' },
    describe: 'basic = one fixed setpoint. program = ramps, steps or patterns. touch = touchscreen.' },
  { key: 'casters', label: 'Casters', ko: '바퀴', type: 'boolean', describe: 'Wheels under the unit.' },
  { key: 'cable_port', label: 'Cable port', ko: '케이블 포트', type: 'boolean',
    describe: 'A hole through the wall for sensor or power cables.' },
  { key: 'recorder', label: 'Temperature recorder', ko: '온도 기록계', type: 'boolean',
    describe: 'Records temperature over time.' },
  { key: 'calibration_certificate', label: 'Calibration certificate', ko: '검교정 성적서', type: 'boolean',
    describe: 'Calibration certificate (검교정 성적서) delivered with the unit.' },
  { key: 'site_power', label: 'Power at the site', ko: '현장 전원', type: 'enum',
    options: { '220v_1ph': '220 V single-phase', '380v_3ph': '380 V three-phase' }, koOptions: { '220v_1ph': '단상 220V', '380v_3ph': '3상 380V' },
    describe: 'The electrical supply the customer says they have. An ordinary wall outlet in Korea is 220v_1ph.' },
  { key: 'doorway_width_mm', label: 'Narrowest doorway', ko: '반입 통로 폭', type: 'integer', unit: 'mm',
    describe: 'Width of the narrowest door, corridor or lift the unit must pass on the way in, in millimetres.' },
  { key: 'quantity', label: 'Quantity', ko: '수량', type: 'integer', koUnit: '대', describe: 'Number of units.' },
];

export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
export const INNER = ['inner_width_mm', 'inner_depth_mm', 'inner_height_mm'];
export const OUTER = ['outer_width_mm', 'outer_depth_mm', 'outer_height_mm'];

/** Keep known fields with a usable value. Everything else is dropped. */
export function cleanRaw(input) {
  const out = {};
  for (const f of FIELDS) {
    const v = input?.[f.key];
    if (v === undefined || v === null || v === '') continue;
    if (f.type === 'boolean') {
      if (typeof v === 'boolean') out[f.key] = v;
    } else if (f.type === 'enum') {
      if (Object.hasOwn(f.options, v)) out[f.key] = v;
    } else {
      const n = Number(v);
      // 0.6 without a unit is kept as it is, so the rules can ask whether metres were meant.
      if (Number.isFinite(n) && n > 0) out[f.key] = f.type === 'integer' && !(f.unit === 'mm' && n < 10) ? Math.round(n) : n;
      else if (n === 0 && f.key === 'shelves') out[f.key] = 0;
    }
  }
  return out;
}

/**
 * Add new statements to what the customer said before. A later volume replaces an earlier
 * size, and a complete later size replaces an earlier volume. When one message holds both,
 * both stay, and the rules check whether they fit together.
 */
export function mergeRaw(before, patch) {
  const a = cleanRaw(before);
  const b = cleanRaw(patch);
  const newSize = INNER.some((k) => k in b);
  if ('capacity_l' in b && !newSize) for (const k of INNER) delete a[k];
  const merged = { ...a, ...b };
  // "300 L" and later "800 high" belong together: the other two sides follow from the volume.
  if (newSize && !('capacity_l' in b) && INNER.every((k) => k in merged)) delete merged.capacity_l;
  return merged;
}

/** A field value in words, for replies, comparisons and the drawing. */
export function sayValue(key, value, lang = 'en') {
  const f = FIELD[key];
  if (value === undefined || value === null) return lang === 'ko' ? '미정' : 'not set';
  if (f.type === 'boolean') return lang === 'ko' ? (value ? '있음' : '없음') : value ? 'yes' : 'no';
  if (f.type === 'enum') {
    const word = (lang === 'ko' ? f.koOptions ?? f.options : f.options)[value];
    return lang === 'en' && f.koOptions && key !== 'site_power' ? word?.toLowerCase() : word;
  }
  if (lang === 'ko' && f.koUnit) return `${value}${f.koUnit}`;
  if (f.unit === '°C') return lang === 'ko' ? `${value}℃` : `${value} °C`;
  return f.unit ? `${value} ${f.unit}` : String(value);
}
