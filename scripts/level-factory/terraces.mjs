/** Roofs, stepped platforms and towers for the second half of the campaign. */
import { TARGET_GAP, deck, pair, ridgeTop, storey } from './lib/blocks.mjs';

const X = [1, 0];
const Z = [0, 1];
const text = (zh, en) => ({ zh, en });
const above = cards => ridgeTop(cards) + TARGET_GAP;

// Each step recommends the orientation of its first card. The other half
// of each A-frame uses the opposite tilt on the same axis.
const supportPreset = (axis, low) => {
  if (low) return axis === X ? 'long_edge_right_10' : 'long_edge_backward_10';
  return axis === X ? 'short_edge_right_10' : 'short_edge_backward_10';
};

const addFloor = (build, label, center, surfaceY, axis, low = false) => {
  const key = `floor_${build.steps.length + 1}`;
  const floor = storey({
    prefix: key, center, surfaceY, leanAxis: axis, step: key,
    kind: low ? 'low' : 'tall',
    spacing: low ? 0.54 : 0.62,
  });
  build.cards.push(...floor.cards);
  build.steps.push({
    key,
    title: text(`${label.zh}支撑`, `${label.en} supports`),
    description: low
      ? text('长边着地，左右各搭一组矮架，给上层留出宽底。', 'Stand two low pairs on their long edges for a broad footing.')
      : axis === X
        ? text('左右各搭一组 A 字架，两条脊线平行。', 'Place an A-frame on each side with parallel ridges.')
        : text('前后各搭一组 A 字架，让四条底边保持平行。', 'Set one pair behind the other with all four bottom edges parallel.'),
    preset: supportPreset(axis, low),
  }, {
    key: `${key}_deck`,
    title: text(`${label.zh}横梁`, `${label.en} deck`),
    description: axis === X
      ? text('横梁长边朝前后，左右各压住一道脊线。', 'Run the long edge front to back and cover both ridges.')
      : text('横梁长边朝左右，前后两侧均匀受力。', 'Run the long edge left to right and balance it on both ridges.'),
    preset: axis === X ? 'flat_portrait' : 'flat_landscape',
  });
  return floor.deckTop + TARGET_GAP;
};

const addRoof = (build, label, apex, surfaceY, low = false) => {
  const key = `roof_${build.steps.length + 1}`;
  build.cards.push(...pair({
    prefix: key, apex, surfaceY, step: key, leanAxis: Z, kind: low ? 'low' : 'tall',
  }));
  build.steps.push({
    key, title: label,
    description: low
      ? text('两张牌用长边着地，前后合成一道低屋脊。', 'Lean two cards on their long edges to make a low ridge.')
      : text('短边落在横梁上，前后两张牌在正中合成尖顶。', 'Rest both short edges on the deck and meet at the center.'),
    preset: supportPreset(Z, low),
  });
};

const addTower = (build, label, center, height) => {
  let surfaceY = 0;
  for (let i = 0; i < height; i++) {
    const floor = text(`${label.zh}第 ${i + 1} 层`, `${label.en} floor ${i + 1}`);
    surfaceY = addFloor(build, floor, center, surfaceY, i % 2 === 0 ? X : Z);
  }
  return surfaceY;
};

const towerBuild = (height, pointed = false) => {
  const build = { cards: [], steps: [] };
  const top = addTower(build, text('塔身', 'Tower'), [0, 0], height);
  if (pointed) addRoof(build, text('塔尖', 'Spire'), [0, 0], top);
  return build;
};

const sawtooth = () => {
  const build = { cards: [], steps: [] };
  addFloor(build, text('后厅', 'Rear hall'), [0, -1.45], 0, X);
  addFloor(build, text('前厅', 'Front hall'), [0, 1.45], 0, X);
  const top = above(build.cards);
  addRoof(build, text('后排屋脊', 'Rear ridge'), [0, -1.5], top, true);
  addRoof(build, text('跨缝屋脊', 'Ridge across the seam'), [0, 0], top, true);
  addRoof(build, text('前排屋脊', 'Front ridge'), [0, 1.5], top, true);
  return build;
};

const pyramid = () => {
  const build = { cards: [], steps: [] };
  // The feet of the middle tier straddle the seam between the two lower decks.
  const top = addFloor(build, text('左台', 'Left base'), [-1.04, 0], 0, X, true);
  addFloor(build, text('右台', 'Right base'), [1.04, 0], 0, X, true);
  const peak = addFloor(build, text('中央高台', 'Upper platform'), [0, 0], top, X, true);
  addRoof(build, text('金字塔尖', 'Pyramid peak'), [0, 0], peak);
  return build;
};

const outpost = () => {
  const build = towerBuild(2);
  build.cards.push(deck({
    id: 'shield', step: 'shield', center: [0, 0], axis: Z, bottomY: above(build.cards),
  }));
  build.steps.push({
    key: 'shield', title: text('十字顶板', 'Crossed cap'),
    description: text('再平铺一张牌，与下方顶板交叉，接住正中的落物。', 'Cross the top deck with a second plate to catch the weight.'),
    preset: 'flat_portrait',
  });
  return build;
};

const skyStairs = () => {
  const build = { cards: [], steps: [] };
  addTower(build, text('左台', 'Left step'), [-1.55, 1.55], 1);
  addTower(build, text('转角', 'Corner'), [1.55, 1.55], 2);
  addTower(build, text('后台', 'Rear step'), [1.55, -1.55], 3);
  return build;
};

const bellTower = () => {
  const build = towerBuild(3, true);
  for (const x of [-3, 3]) {
    const wing = text(x < 0 ? '左翼' : '右翼', x < 0 ? 'Left wing' : 'Right wing');
    const top = addFloor(build, wing, [x, 0], 0, Z);
    addRoof(build, text(`${wing.zh}屋顶`, `${wing.en} roof`), [x, 0], top, true);
  }
  return build;
};

export const terraceStructures = {
  'seven-card-gable': () => towerBuild(1, true),
  'sawtooth-hall': sawtooth,
  'light-spire': () => towerBuild(2, true),
  'step-pyramid': pyramid,
  'storm-outpost': outpost,
  'sky-stairs': skyStairs,
  'bell-tower': bellTower,
  'cloud-citadel': () => towerBuild(4),
};
