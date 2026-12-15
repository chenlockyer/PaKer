/**
 * Card construction in an elliptical frame.
 *
 * The game stores a card as a `width × thickness × height` box whose local axes
 * are X = width (1.8), Y = thickness (0.02), Z = height (2.8). Everything here
 * places cards by naming those two directions instead of using Euler angles:
 *
 *   heightDir   where the 2.8 long edge points
 *   normal      where the printed face points
 *
 * Three card poses cover the whole colosseum:
 *
 *   sidebar     an upright card, face outwards — one side of a pier
 *   plank       a flat card, its 2.8 length along a chosen plan direction
 *   raker       a flat card tilted on a slope — used only for stair nosings
 *
 * Cards are given a suit and rank from a deterministic pattern so a rebuilt
 * structure looks identical every time, and so long runs of one suit appear
 * where the reference has them.
 */

import { cardAtCenter, CARD_SIZES } from '../../level-factory/lib/cards.mjs';
import { cross, normalize } from '../../level-factory/lib/math.mjs';

export const SIZE = CARD_SIZES.BRIDGE;
export const HALF_WIDTH = SIZE.width / 2;
export const HALF_HEIGHT = SIZE.height / 2;
export const HALF_THICKNESS = SIZE.thickness / 2;

export const DEG = Math.PI / 180;

const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/**
 * Deterministic deck. `stride` jumps through the 52 card deck so neighbouring
 * cards differ, while every 4th card repeats a suit the way the reference does.
 */
export const deckAt = (index, stride = 7) => {
  const card = ((index * stride) % 52 + 52) % 52;
  const suit = SUITS[card % 4];
  return {
    suit,
    rank: RANKS[Math.floor(card / 4)],
    color: suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black',
  };
};

const toPlan = (vector) => [vector[0], vector[2]];

/**
 * An upright card standing on `surfaceY`, its face pointing along `faceDir`.
 *
 * `tilt` leans the top of the card towards `-faceDir` (i.e. inwards when the
 * face points outwards), which is how every pier in the reference is built: the
 * four cards of a box pier lean in and brace each other.
 *
 * The card is positioned by its bottom edge, so `point` is where that edge sits
 * on the ground plane.
 */
export const sidebar = ({
  id,
  point,
  faceDir,
  surfaceY = 0,
  tilt = 5,
  index = 0,
  lift = 0,
}) => {
  const face = normalize([faceDir[0], 0, faceDir[1]]);
  const angle = tilt * DEG;
  const inward = [-face[0] * Math.sin(angle), Math.cos(angle), -face[2] * Math.sin(angle)];
  const heightDir = normalize(inward);
  const widthDir = normalize(cross(face, heightDir));
  const centre = [
    point[0] + heightDir[0] * HALF_HEIGHT,
    surfaceY + heightDir[1] * HALF_HEIGHT + HALF_THICKNESS + lift,
    point[1] + heightDir[2] * HALF_HEIGHT,
  ];
  return {
    ...cardAtCenter({ id, center: centre, heightDir, normal: face }),
    ...deckAt(index),
  };
};

/**
 * A flat card lying at `bottomY`, its 2.8 length along `axis` (a plan vector).
 * This is the deck / lintel / tread card.
 */
export const plank = ({
  id,
  center,
  axis = [1, 0],
  bottomY,
  index = 0,
  lift = 0,
}) => {
  const along = normalize([axis[0], 0, axis[1]]);
  return {
    ...cardAtCenter({
      id,
      center: [center[0], bottomY + HALF_THICKNESS + lift, center[1]],
      heightDir: along,
      normal: [0, 1, 0],
    }),
    ...deckAt(index),
  };
};

/** A flat card tilted about `axis`, rising by `slope` degrees — a stair nosing. */
export const raker = ({
  id,
  center,
  axis = [1, 0],
  bottomY,
  slope = 20,
  index = 0,
}) => {
  const along = normalize([axis[0], 0, axis[1]]);
  const angle = slope * DEG;
  const heightDir = normalize([
    along[0] * Math.cos(angle),
    Math.sin(angle),
    along[2] * Math.cos(angle),
  ]);
  const normal = normalize([
    -along[0] * Math.sin(angle),
    Math.cos(angle),
    -along[2] * Math.sin(angle),
  ]);
  return {
    ...cardAtCenter({
      id,
      center: [center[0], bottomY + HALF_THICKNESS, center[1]],
      heightDir,
      normal,
    }),
    ...deckAt(index),
  };
};

/** Plan-frame at parameter `t` on the ellipse ring offset inwards by `d`. */
export const frameAt = (ellipse, t, d = 0) => {
  const point = ellipse.offsetPoint(t, d);
  const radial = ellipse.normal(t);
  const tangent = ellipse.tangent(t);
  return { point, radial, tangent, t, d };
};

export { toPlan };