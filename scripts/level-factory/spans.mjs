/** Bridges are assembled pier by pier, then joined at the measured cap height. */
import { TARGET_GAP, deck, pair, ridgeTop, storey } from './lib/blocks.mjs';

const X = [1, 0];
const Z = [0, 1];
const text = (zh, en) => ({ zh, en });
const above = cards => ridgeTop(cards) + TARGET_GAP;

// Crossing the axes on the upper tier keeps each foot on the span below it.
const addPiers = ({ cards, steps }, piers, surfaceY = 0) => {
  const upper = surfaceY > 0;
  for (const [x, z, zh, en] of piers) {
    const key = `pier_${steps.length + 1}`;
    const pier = storey({
      prefix: key,
      center: [x, z],
      surfaceY,
      leanAxis: upper ? X : Z,
      step: key,
    });
    cards.push(...pier.cards);
    steps.push({
      key,
      title: text(`${zh}支撑`, `${en} supports`),
      description: upper
        ? text('把支撑转过 90°，两组牌脚都落在桥面上。', 'Turn the supports 90° so both pairs stand on the span.')
        : text('前后各立一组 A 字架，两道脊线保持平行。', 'Build one A-frame behind the other with parallel ridges.'),
      preset: upper ? 'short_edge_right_10' : 'short_edge_backward_10',
    }, {
      key: `${key}_deck`,
      title: text(`${zh}顶板`, `${en} cap`),
      description: upper
        ? text('顶板沿前后方向平放，盖住两道脊线。', 'Lay the cap front to back across both ridges.')
        : text('让顶板左右两端伸出同样的长度，留出搭桥的位置。', 'Leave the same overhang on both ends of the cap to carry the spans.'),
      preset: upper ? 'flat_portrait' : 'flat_landscape',
    });
  }
};

const addSpans = ({ cards, steps }, key, centers, axis, bottomY, title, description) => {
  centers.forEach((center, index) => {
    cards.push(deck({ id: `${key}_${index + 1}`, center, axis, bottomY, step: key }));
  });
  steps.push({ key, title, description, preset: axis === X ? 'flat_landscape' : 'flat_portrait' });
};

const doubleSpan = (spacing = 3.7) => {
  const bridge = { cards: [], steps: [] };
  addPiers(bridge, [
    [-spacing, 0, '左墩', 'Left pier'],
    [0, 0, '中墩', 'Center pier'],
    [spacing, 0, '右墩', 'Right pier'],
  ]);
  addSpans(bridge, 'spans', [[-spacing / 2, 0], [spacing / 2, 0]], X, above(bridge.cards),
    text('双跨桥面', 'Twin spans'),
    text('两张桥面各搭住中墩的一端，正中间留出空隙。', 'Rest one span on each end of the center pier, leaving a gap in the middle.'));
  return bridge;
};

const ringBridge = () => {
  const bridge = { cards: [], steps: [] };
  // Four coplanar spans. The front and back cards clear the side cards at every corner.
  const x = 2.36;
  const z = 1.8;
  addPiers(bridge, [
    [-x, -z, '左后墩', 'Rear left pier'],
    [x, -z, '右后墩', 'Rear right pier'],
    [-x, z, '左前墩', 'Front left pier'],
    [x, z, '右前墩', 'Front right pier'],
  ]);
  const bottomY = above(bridge.cards);
  addSpans(bridge, 'across', [[0, -z], [0, z]], X, bottomY,
    text('前后两廊', 'Front and rear walks'),
    text('先铺两条横廊，四角的顶板各留出一半。', 'Bridge the front and back rows, keeping the outer part of each cap clear.'));
  addSpans(bridge, 'sides', [[-x, 0], [x, 0]], Z, bottomY,
    text('左右合围', 'Close the loop'),
    text('转过 90° 补齐两侧，四条廊道保持同高。', 'Turn the last two cards 90° and close the loop at the same height.'));
  return bridge;
};

const gatehouse = () => {
  const bridge = { cards: [], steps: [] };
  addPiers(bridge, [[-1.7, 0, '左墩', 'Left pier'], [1.7, 0, '右墩', 'Right pier']]);
  addSpans(bridge, 'floor', [[0, 0]], X, above(bridge.cards),
    text('楼阁地板', 'Pavilion floor'),
    text('让桥面正对桥洞中心，左右两端都压在墩顶。', 'Center the floor over the opening with both ends resting on the piers.'));
  addPiers(bridge, [[0, 0, '楼阁', 'Pavilion']], above(bridge.cards));
  bridge.cards.push(...pair({
    prefix: 'roof',
    apex: [0, 0],
    surfaceY: above(bridge.cards),
    kind: 'low',
    leanAxis: Z,
    step: 'roof',
  }));
  bridge.steps.push({
    key: 'roof',
    title: text('双坡屋顶', 'Gable roof'),
    description: text('让两张牌的长边压住顶板，前后相向合拢成屋脊。', 'Rest both long edges on the cap and lean the cards together along the ridge.'),
    preset: 'long_edge_backward_10',
  });
  return bridge;
};

const highAqueduct = () => {
  const spacing = 3.2;
  const bridge = doubleSpan(spacing);
  addPiers(bridge, [
    [-spacing / 2, 0, '左上墩', 'Upper left pier'],
    [spacing / 2, 0, '右上墩', 'Upper right pier'],
  ], above(bridge.cards));
  addSpans(bridge, 'top', [[0, 0]], X, above(bridge.cards),
    text('上层合龙', 'Upper span'),
    text('最后一张牌横跨两座上墩，中心对准底层中墩。', 'Join the upper piers with one card centered over the middle pier below.'));
  return bridge;
};

export const spanStructures = {
  'double-span': doubleSpan,
  'ring-bridge': ringBridge,
  gatehouse,
  'high-aqueduct': highAqueduct,
};
