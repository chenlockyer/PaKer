/**
 * Physics throughput of clean arcade geometry.
 *
 *   node scripts/colosseum/probe-physics.mjs
 *   PROBE_SEGMENTS=24,40,64 node scripts/colosseum/probe-physics.mjs
 *
 * The first probe (`probe-capacity.mjs`) built rings whose piers interpenetrated,
 * so its numbers measured contact-manifold churn rather than simulation cost.
 * This one builds a *valid* single ring (no card inside another, verified with
 * the level factory's SAT gap), then reports how many simulated seconds fit into
 * one wall-clock second — the number that decides whether a structure can be
 * loaded with physics on.
 */

import RAPIER from '@dimforge/rapier3d-compat';
import { interpenetrations, minimumCardGap, structureBounds } from '../level-factory/lib/cards.mjs';
import { arcadeRing } from './lib/parts.mjs';

await RAPIER.init();

const SEGMENTS = (process.env.PROBE_SEGMENTS ?? '16,24,32,48,64')
  .split(',')
  .map(value => Number(value.trim()))
  .filter(Boolean);
const SECONDS = Number(process.env.PROBE_SECONDS ?? 3);

const run = segments => {
  const radius = (segments * 1.9) / (2 * Math.PI);
  const ring = arcadeRing({ prefix: 'probe', radius, segments, surfaceY: 0, tiers: 2 });
  const cards = ring.cards;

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
  const bodies = cards.map(card => {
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
    return body;
  });

  const steps = Math.round(SECONDS * 60);
  const started = performance.now();
  for (let step = 0; step < steps; step += 1) world.step();
  const elapsed = (performance.now() - started) / 1000;
  const asleep = bodies.filter(body => body.isSleeping()).length;
  const worst = Math.max(...bodies.map(body => {
    const position = body.translation();
    return position.y;
  }));
  world.free();

  const bounds = structureBounds(cards);
  return {
    segments,
    cards: cards.length,
    rate: SECONDS / elapsed,
    msPerStep: (elapsed / steps) * 1000,
    asleep,
    minGap: minimumCardGap(cards),
    overlaps: interpenetrations(cards, -0.003).length,
    size: [
      bounds.max[0] - bounds.min[0],
      bounds.max[2] - bounds.min[2],
      bounds.max[1] - bounds.min[1],
    ],
    topY: worst,
  };
};

console.log(`clean 2-tier arcade ring · ${SECONDS}s simulated\n`);
console.log('  seg  cards   sim s / wall s   ms/step   asleep   minGap   overlap   size (m)');
for (const segments of SEGMENTS) {
  const result = run(segments);
  console.log(
    `  ${String(result.segments).padStart(3)}  ${String(result.cards).padStart(5)}   ` +
    `${result.rate.toFixed(2).padStart(13)}   ${result.msPerStep.toFixed(2).padStart(7)}   ` +
    `${String(result.asleep).padStart(6)}   ${result.minGap.toFixed(3).padStart(7)}   ` +
    `${String(result.overlaps).padStart(7)}   ${result.size.map(v => v.toFixed(1)).join(' × ')}`,
  );
}