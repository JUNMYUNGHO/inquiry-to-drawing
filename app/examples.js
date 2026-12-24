/** Made-up messages. `en` is a translation for readers who do not know Korean. */
export const EXAMPLES = [
  { title: 'Missing hinge side, then a correction', turns: [
    { text: '내부 600×500×700mm, 최고 200도, 선반 3단에 안이 보이는 창으로 1대 견적 부탁드립니다.', en: 'Inside 600 × 500 × 700 mm, up to 200 degrees, 3 shelves, a window to see inside, 1 unit, please quote.' },
    { text: '경첩은 왼쪽으로 해주세요. 그리고 높이는 700이 아니라 900이요.', en: 'Hinge on the left, please. And the height is 900, not 700.' },
    { text: '높이를 100 더 높이고 바퀴도 달아주세요.', en: 'Make it 100 higher and add casters.' },
  ] },
  { title: 'Handle side and hinge side', turns: [
    { text: '손잡이는 오른쪽이요. 내부 600x500x700, 150도.', en: 'The handle is on the right. Inside 600 x 500 x 700, 150 degrees.' },
    { text: '경첩도 오른쪽으로 해주세요.', en: 'The hinge on the right as well, please.' },
  ] },
  { title: 'A door that "opens to the left"', turns: [
    { text: '문은 왼쪽으로 열리게 해주세요. 내부 600x500x700, 150도입니다.', en: 'The door should open to the left. Inside 600 x 500 x 700, 150 degrees.' },
    { text: '정면에서 볼 때 경첩이 오른쪽입니다.', en: 'Seen from the front, the hinge is on the right.' },
  ] },
  { title: 'Three units in one size', turns: [
    { text: '내부 60cm x 500 x 0.7m, 120도, 경첩 왼쪽입니다.', en: 'Inside 60 cm x 500 x 0.7 m, 120 degrees, hinge on the left.' },
    { text: '높이를 10cm 낮춰주세요.', en: 'Make it 10 cm lower.' },
  ] },
  { title: 'A number with the wrong unit', turns: [
    { text: '내부 600x500x70, 120도입니다. 경첩은 오른쪽이요.', en: 'Inside 600 x 500 x 70, 120 degrees. Hinge on the right.' },
  ] },
  { title: 'Size and volume disagree', turns: [
    { text: '내부 600x500x700이고 300리터는 되어야 합니다. 100도, 경첩 왼쪽.', en: 'Inside 600 x 500 x 700, and it has to hold 300 litres. 100 degrees, hinge on the left.' },
  ] },
  { title: 'Two different heights', turns: [
    { text: '내부 600x500x700에 100도요. 높이는 900입니다. 경첩은 왼쪽.', en: 'Inside 600 x 500 x 700, 100 degrees. The height is 900. Hinge on the left.' },
  ] },
  { title: 'The space is too small (English)', turns: [
    { text: 'We have a space of 800 x 800 x 1200 mm. Inside 700 x 600 x 900 mm, 150 °C, hinge on the left.' },
    { text: 'Make it 600 wide and drop the height to 700.' },
  ] },
  { title: 'Narrow doorway', turns: [
    { text: '내부 900x800x1200 건조기 1대, 200도요. 참고로 실험실 문 폭이 900mm입니다.', en: 'One oven, inside 900 x 800 x 1200, 200 degrees. By the way, the lab door is 900 mm wide.' },
  ] },
  { title: 'Flammable solvent', turns: [
    { text: '에탄올로 세척한 부품을 말리려고 합니다. 내부 600x500x600, 80도, 경첩 오른쪽입니다.', en: 'We want to dry parts that were cleaned with ethanol. Inside 600 x 500 x 600, 80 degrees, hinge on the right.' },
  ] },
];
