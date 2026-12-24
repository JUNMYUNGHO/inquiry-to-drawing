/** Turns written numbers into digits and splits a message into sentences. */

const DIGIT = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const PLACE = { 십: 10, 백: 100, 천: 1000 };
const NATIVE = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
const ENGLISH = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

const D = '[일이삼사오육칠팔구]';
// 이 is also a particle ("오백이 넘으면"), so as a last digit it needs a unit right behind it.
const SINO = new RegExp(`(^|[^가-힣])((?:${D}?천)?(?:${D}?백)?(?:${D}?십)?(?:[일삼사오육칠팔구]|이(?=도|리터|밀리|센치|센티|미터))?)(?=도|리터|밀리|센치|센티|미터|에|이고|이며|이요|이에요|이\\s|은\\s|을\\s|까지|입니다|정도|짜리|으로|로|,|\\s|x|$)`, 'g');
const COUNT = /(^|[^가-힣])(한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*(?=(?:개(?!월)|단(?!계)|장|칸|대(?![략로신상해부기표형])))/g;
const ENGLISH_COUNT = new RegExp(`\\b(${Object.keys(ENGLISH).join('|')})\\b(?=\\s+(?:[a-z]+\\s+){0,2}(?:shel(?:f|ves)|trays?|units?|ovens?|pieces?|pcs))`, 'gi');

function sino(word) {
  let total = 0;
  let digit = 0;
  for (const ch of word) {
    if (DIGIT[ch]) digit = DIGIT[ch];
    else { total += (digit || 1) * PLACE[ch]; digit = 0; }
  }
  return total + digit;
}

export function normalize(text) {
  return text.normalize('NFKC')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[×✕✖∗*]/g, 'x')
    .replace(/[“”″]|′′|''/g, '"')
    .replace(/[‘’′]/g, "'")
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(SINO, (all, before, word) => (/[십백천]/.test(word) ? before + sino(word) : all))
    .replace(COUNT, (all, before, word) => before + NATIVE[word])
    .replace(ENGLISH_COUNT, (word) => ENGLISH[word.toLowerCase()]);
}

export const sentences = (text) => text.split(/[!?\n;]+|\.(?!\d)/).map((s) => s.trim()).filter(Boolean);

export const isKorean = (text) => /[가-힣]/.test(text);
