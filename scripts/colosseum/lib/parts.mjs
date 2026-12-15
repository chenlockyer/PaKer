/**
 * The colosseum's card vocabulary.
 *
 * Every element is built from the two things a card can do: stand on an edge
 * (leaning against a partner) or lie flat. The reference build uses exactly these
 * three devices, and so does this one:
 *
 *   bay    two leaning pairs + a cap plank. That is one arcade pier, 5 cards,
 *          and its cap is a flat card lying *tangentially*, so neighbouring caps
 *          chain into a continuous ring — the arcade's floor and its entablature
 *          in one card.
 *   ring   a chain of bays sampled by arc length around an ellipse, so bays are
 *          evenly spaced even where the ellipse curves fastest.
 *   podium a ring of standing cards closing the arena.
 *
 * Why the pier leans *radially* and the cap lies tangentially: that is the only
 * combination that both looks like an arcade from outside (broad faces towards
 * the viewer) and puts a flat card across two parallel ridge lines, which is the
 * one contact pattern proven stable in this engine (`storey` in the level
 * factory). A pier leaning the other way would present its thin edge instead and
 * leave every cap balancing on a knife edge.
 *
 * Bay pitch is tied to the card: a cap is 2.8 m long, so bays at <= 2.86 m pitch
 * leave the caps end to end with a hairline joint. That continuous cap ring is
 * what carries the next tier, so the load path runs pier -> cap -> pier with no
 * cantilever anywhere.
 */

import { TARGET_GAP, deck, pair, ridgeTop } from '../../level-factory/lib/blocks.mjs';
import { cardAtCenter } from '../../level-factory/lib/cards.mjs';
import { cross, normalize } from '../../level-factory/lib/math.mjs';
import { DEG, HALF_HEIGHT, HALF_THICKNESS, HALF_WIDTH, SIZE, deckAt } from './cards.mjs';

/** The two pairs of a bay sit this far apart along the radius. */
export const BAY_SPREAD = 0.62;
/** Cap length is the card's long edge; bays must not exceed this pitch. */
export const MAX_BAY_PITCH = 2.86;
/** Height of one storey: apex of the pair plus one card thickness. */
export const STOREY_HEIGHT = 2.8 * Math.cos(10 * DEG) + SIZE.thickness + TARGET_GAP;

/**
 * One arcade pier at parameter `t` on the ring offset `d` metres inwards.
 *
 * Returns its cards, the height its cap reaches, and the plan footprint so a
 * caller can stack the next tier on the same angular position.
 */
export const bay = ({ prefix, ellipse, t, d = 0, surfaceY = 0, index = 0 }) => {
  const radial = ellipse.normal(t);
  const tangent = ellipse.tangent(t);
  const cards = [];

  for (const [side, sign] of [[0, -1], [1, 1]]) {
    const apex = ellipse.offsetPoint(t, d + sign * BAY_SPREAD);
    cards.push(...pair({
      prefix: `${prefix}_p${side}`,
      apex,
      leanAxis: radial,
      surfaceY,
      kind: 'tall',
      step: 'bay',
    }));
  }

  const ridge = ridgeTop(cards);
  const centre = ellipse.offsetPoint(t, d);
  const cap = deck({
    id: `${prefix}_cap`,
    center: centre,
    axis: tangent,
    bottomY: ridge + TARGET_GAP,
    step: 'cap',
  });
  cards.push({ ...cap, ...deckAt(index) });

  return {
    cards,
    topY: ridge + TARGET_GAP + SIZE.thickness,
    centre,
    radial,
    tangent,
  };
};

/**
 * A full arcade ring: `count` bays evenly spaced by arc length.
 *
 * Returns the cards plus the pitch actually used, so the caller can check it
 * against `MAX_BAY_PITCH` and shrink the bay count if the ellipse is too big.
 */
export const bayRing = ({ prefix, ellipse, count, d = 0, surfaceY = 0, phase = 0 }) => {
  const parameters = ellipse.sampleUniform(count, d, phase);
  const cards = [];
  let topY = surfaceY;
  parameters.forEach((t, index) => {
    const built = bay({
      prefix: `${prefix}_b${String(index).padStart(3, '0')}`,
      ellipse,
      t,
      d,
      surfaceY,
      index,
    });
    cards.push(...built.cards);
    topY = Math.max(topY, built.topY);
  });
  return {
    cards,
    topY,
    count,
    pitch: ellipse.perimeter(d) / count,
  };
};

/** How many bays of at most `MAX_BAY_PITCH` fit on the ring offset by `d`. */
export const bayCountFor = (ellipse, d = 0, maxPitch = MAX_BAY_PITCH) =>
  Math.max(3, Math.floor(ellipse.perimeter(d) / maxPitch));

/**
 * A ring of flat cards laid tangentially at `d`, at `count` positions.
 * Used for the walkway floors between tiers and for the cavea treads.
 *
 * Each card is turned to the tangent at its own parameter, so the fan opens as
 * the radius falls; `count` is chosen by the caller so neighbours stay clear.
 */
export const plankRing = ({
  prefix,
  ellipse,
  count,
  d = 0,
  bottomY,
  phase = 0,
  axis = 'tangent',
}) => {
  const parameters = ellipse.sampleUniform(count, d, phase);
  return parameters.map((t, index) => {
    const centre = ellipse.offsetPoint(t, d);
    const along = axis === 'tangent' ? ellipse.tangent(t) : ellipse.normal(t);
    return {
      ...deck({
        id: `${prefix}_${String(index).padStart(3, '0')}`,
        center: centre,
        axis: along,
        bottomY,
        step: 'floor',
      }),
      ...deckAt(index),
    };
  });
};

/**
 * A radial course of flat cards: one card per bay spanning from `dInner` to
 * `dOuter`, its length along the radius. Laid on top of a tangential course this
 * makes the crossed two-layer floor the palace proved stable.
 */
export const radialCourse = ({
  prefix,
  ellipse,
  count,
  d,
  bottomY,
  phase = 0,
}) => {
  const parameters = ellipse.sampleUniform(count, d, phase);
  return parameters.map((t, index) => ({
    ...deck({
      id: `${prefix}_${String(index).padStart(3, '0')}`,
      center: ellipse.offsetPoint(t, d),
      axis: ellipse.normal(t),
      bottomY,
      step: 'floor',
    }),
    ...deckAt(index),
  }));
};

/**
 * A ring of single standing cards, leaning outwards slightly — the attic wall.
 * `tilt` is small because a lone card has no partner to brace against; the
 * outward lean lets each one rest on the ring of caps behind it.
 */
export const uprightRing = ({
  prefix,
  ellipse,
  count,
  d = 0,
  surfaceY,
  tilt = 4,
  phase = 0,
}) => {
  const parameters = ellipse.sampleUniform(count, d, phase);
  const angle = tilt * DEG;
  const cards = parameters.map((t, index) => {
    const radial = ellipse.normal(t);
    const tangent = ellipse.tangent(t);
    const point = ellipse.offsetPoint(t, d);
    // Lean outwards: the top of the card moves along +radial.
    const heightDir = normalize([
      radial[0] * Math.sin(angle),
      Math.cos(angle),
      radial[1] * Math.sin(angle),
    ]);
    const normal = normalize(cross(heightDir, tangent));
    return {
      ...cardAtCenter({
        id: `${prefix}_${String(index).padStart(3, '0')}`,
        center: [
          point[0] + heightDir[0] * HALF_HEIGHT,
          surfaceY + heightDir[1] * HALF_HEIGHT + HALF_THICKNESS,
          point[1] + heightDir[2] * HALF_HEIGHT,
        ],
        heightDir,
        normal,
      }),
      ...deckAt(index),
    };
  });
  return {
    cards,
    topY: surfaceY + Math.cos(angle) * SIZE.height,
  };
};

/**
 * Corbelled spandrel: two flat cards stepping inwards over an opening, giving the
 * arcade its shallow arch silhouette. Each step is supported by the cap below it
 * and held by the friction of the one above, exactly like the reference's
 * stepped arch heads.
 */
export const corbel = ({
  prefix,
  ellipse,
  t,
  d,
  bottomY,
  span = 0.78,
  index = 0,
}) => {
  const centre = ellipse.offsetPoint(t, d);
  const tangent = ellipse.tangent(t);
  const radial = ellipse.normal(t);
  const cards = [];
  let level = bottomY;

  // First step: a card laid along the radius, hung over the opening.
  cards.push({
    ...deck({
      id: `${prefix}_c1`,
      center: [centre[0] - tangent[0] * span * 0.5, centre[1] - tangent[1] * span * 0.5],
      axis: radial,
      bottomY: level,
      step: 'corbel',
    }),
    ...deckAt(index),
  });
  level += SIZE.thickness + TARGET_GAP;

  // Second step: the other way, closing the gap.
  cards.push({
    ...deck({
      id: `${prefix}_c2`,
      center: [centre[0] - tangent[0] * span * 0.2, centre[1] - tangent[1] * span * 0.2],
      axis: tangent,
      bottomY: level,
      step: 'corbel',
    }),
    ...deckAt(index + 1),
  });

  return { cards, topY: level + SIZE.thickness };
};

export { HALF_WIDTH, HALF_HEIGHT, HALF_THICKNESS, SIZE };