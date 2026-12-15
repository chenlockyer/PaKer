/**
 * How many cards can this physics actually hold?
 *
 *   node scripts/colosseum/probe-capacity.mjs            # 500..4000 cards
 *   PROBE_COUNTS=1000,2000 node scripts/colosseum/probe-capacity.mjs
 *
 * Builds the same kind of arcade ring the colosseum will use (pier pairs plus
 * lintel planks, bent around a circle) at increasing card counts and reports
 * simulated steps per second of wall clock. No browser, no WebGL, so the answer
 * is a clean measure of Rapier plus the game's parameters.
 */

import RAPIER from '@dimforge/rapier3d-compat';
import { pair, deck, TARGET_GAP } from '../level-factory/lib/blocks.mjs';
import { structureBounds } from '../level-factory/lib/cards.mjs';

await RAPIER.init();

const COUNTS = (process.env.PROBE_COUNTS ?? '500,1000,1500,2000,3000,4000')
  .split(',')
  .map(value => Number(value.trim()))
  .filter(Boolean);
const SECONDS = Number(process.env.PROBE_SECONDS ?? 2);

/**
 * One arcade ring: `segments` pier pairs on a circle of radius `radius`, each
 * rotated to face the centre, with a lintel plank across every gap.
 */
const buildRing = (segments, radius, surfaceY, prefix) => {
  const cards = [];
  const circumference = 2 * Math.PI * radius;
  const pitch = circumference / segments;
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    // Lean tangentially: the pair ridge then points radially, so a plank laid
    // tangentially bridges two neighbouring piers like a lintel.
    const lean = [-Math.sin(angle), Math.cos(angle)];
    const built = pair({
      prefix: `${prefix}_p${index}`,
      apex: [x, z],
      leanAxis: lean,
      surfaceY,
      kind: 'tall',
    });
    cards.push(...built);
  }
  const ridge = surfaceY + 2.8 * Math.cos((10 * Math.PI) / 180) + TARGET_GAP;
  if (pitch > 2.0) return cards;
  for (let index = 0; index < segments; index += 1) {
    const angle = ((index + 0.5) / segments) * Math.PI * 2;
    const lean = [-Math.sin(angle), Math.cos(angle)];
    cards.push(deck({
      id: `${prefix}_d${index}`,
      center: [Math.cos(angle) * radius, Math.sin(angle) * radius],
      axis: lean,
      bottomY: ridge,
    }));
  }
  return cards;
};

const runOne = async (target) => {
  const rings = [];
  let count = 0;
  let radius = 9;
  // Fill rings outward until we reach the target card count.
  while (count < target) {
    const segments = Math.max(8, Math.round((2 * Math.PI * radius) / 1.9));
    const ring = buildRing(segments, radius, 0, `r${rings.length}`);
    const cost = ring.length;
    if (count + cost > target && rings.length > 0) break;
    rings.push(ring);
    count += cost;
    radius += 1.4;
  }
  const cards = rings.flat();

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  world.integrationParameters.maxCcdSubsteps = 2;
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(120, 0.5, 120)
      .setFriction(1.1)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply),
    ground,
  );
  for (const card of cards) {
    const [qx, qy, qz, qw] = card.quaternion;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(card.position[0], card.position[1], card.position[2])
        .setRotation({ x: qx, y: qy, z: qz, w: qw })
        .setLinearDamping(0.5)
        .setAngularDamping(0.5)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.9, 0.01, 1.4)
        .setMass(0.1)
        .setFriction(1)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply),
      body,
    );
  }

  const steps = Math.round(SECONDS * 60);
  const started = performance.now();
  for (let step = 0; step < steps; step += 1) world.step();
  const elapsed = (performance.now() - started) / 1000;
  const sleeping = new Set();
  for (let index = 0; index < world.bodies.len(); index += 1) {
    const body = world.getRigidBody(index);
    if (body?.isSleeping()) sleeping.add(body.handle);
  }
  world.free();

  const bounds = structureBounds(cards);
  return {
    cards: cards.length,
    seconds: elapsed,
    ratio: elapsed / SECONDS,
    fps: (steps / 60) / elapsed,
    size: [
      bounds.max[0] - bounds.min[0],
      bounds.max[2] - bounds.min[2],
      bounds.max[1] - bounds.min[1],
    ],
    sleeping: sleeping.size,
  };
};

console.log(`probe: ${COUNTS.join(', ')} cards · ${SECONDS}s each\n`);
console.log('  cards   sim/wall   steps/s   size (m)          sleeping');
for (const target of COUNTS) {
  const result = await runOne(target);
  console.log(
    `  ${String(result.cards).padStart(5)}  ${result.ratio.toFixed(2).padStart(8)}x  ` +
    `${result.fps.toFixed(0).padStart(7)}   ` +
    `${result.size.map(value => value.toFixed(1)).join(' × ').padEnd(18)} ${result.sleeping}`,
  );
}