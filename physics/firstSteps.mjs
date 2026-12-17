import RAPIER from '@dimforge/rapier3d-compat';
import { pair, storey, tower, deck, TARGET_GAP } from '../scripts/level-factory/lib/blocks.mjs';
import { cardAtCenter } from '../scripts/level-factory/lib/cards.mjs';
import { boxGap, rotate, cross, DEG } from '../scripts/level-factory/lib/math.mjs';

let ready;
export const initTable = () => (ready ??= RAPIER.init());
export const dt = 1 / 120;
export const goal = 90;
export const muzzle = [0, 1.45, 8];
export const safetyRadius = 1.15;

// A gabled gatehouse, then a taller keep whose successive floors turn through 90 degrees.
export function castle(stage) {
  const buildGate = () => {
    const towers = [-1, 1].map((side) =>
      storey({ prefix: 'gate' + side, center: [side * 2.25, 0], leanAxis: [0, 1] }),
    );
    const top = towers[0].deckTop + TARGET_GAP;
    const bridge = deck({ id: 'lintel', center: [0, 0], bottomY: top });
    const roofline = [-1, 1].flatMap((side) =>
      pair({ prefix: 'spire' + side, apex: [side * 2.25, 0], surfaceY: top, tilt: 12 * DEG }),
    );
    const balcony = pair({
      prefix: 'balcony',
      apex: [0, 0],
      kind: 'low',
      leanAxis: [0, 1],
      surfaceY: top + 0.02 + TARGET_GAP,
      tilt: 22 * DEG,
    });
    return [...towers.flatMap((t) => t.cards), bridge, ...roofline, ...balcony];
  };
  const buildKeep = () => {
    const base = tower({ prefix: 'keep', storeys: 2 });
    const crown = pair({
      prefix: 'crown',
      apex: [0, 0],
      kind: 'low',
      leanAxis: [0, 1],
      surfaceY: base.deckTop + TARGET_GAP,
      tilt: 24 * DEG,
    });
    return [...base.cards, ...crown];
  };
  return (stage === 0 ? buildGate() : buildKeep()).map((p, i) => ({
    ...p,
    kind: 'card',
    face: rotate(p.quaternion, [0, 1, 0]),
    upright: rotate(p.quaternion, [0, 0, 1])[1] > 0.5,
    rank: ['A', '10', 'Q', 'J', 'K'][i % 5],
    color: i % 2 ? 'black' : 'red',
  }));
}

export const roof = pair({ prefix: 'roof', apex: [0, 0], tilt: 30 * DEG }).map((p) => ({
  ...p,
  kind: 'card',
  upright: true,
}));
export const shield = pair({ prefix: 'shield', apex: [-2, 0], tilt: 15 * DEG }).map((p) => ({
  ...p,
  kind: 'card',
  upright: true,
}));
export function support(x, z, tilt, yaw = 0) {
  const a = tilt * DEG,
    b = yaw * DEG;
  const up = [Math.sin(a) * Math.cos(b), Math.cos(a), -Math.sin(a) * Math.sin(b)];
  const width = [Math.sin(b), 0, Math.cos(b)];
  return {
    ...cardAtCenter({
      id: 'support',
      center: [x, 1.4 * Math.cos(a) + 0.01 * Math.abs(Math.sin(a)) + 0.001, z],
      heightDir: up,
      normal: cross(up, width),
    }),
    kind: 'card',
    upright: true,
  };
}

const king = {
  kind: 'king',
  position: [0, 0.551, 0],
  quaternion: [0, 0, 0, 1],
  dimensions: { width: 0.66, height: 0.66, thickness: 1.1 },
};
const ball = { kind: 'ball', position: [0.2, 4.6, 0], quaternion: [0, 0, 0, 1] };
export function valid(p, others) {
  return [king, ...others].every((other) => boxGap(p, other) >= -0.00001);
}
export function layout(stage, supports) {
  return stage < 2 ? castle(stage) : [king, ...supports, ...(stage === 2 ? [ball] : [])];
}

// Solve for a velocity reaching the chosen 3D point, compensating for gravity.
export function trajectory(target, power) {
  const offset = target.map((v, i) => v - muzzle[i]);
  const duration = Math.hypot(...offset) / (15 + 20 * power);
  const velocity = offset.map((v) => v / duration);
  velocity[1] += 4.905 * duration;
  const length = Math.hypot(...velocity);
  const [x, y, z] = velocity.map((v) => v / length);
  const shot = cardAtCenter({
    id: 'bolt',
    center: muzzle,
    heightDir: [-x, -y, -z],
    normal: cross([-x, -y, -z], [-z, 0, x]),
  });
  return { velocity, shot: { ...shot, kind: 'shot' } };
}

export function simulate(stage, supports, target = [0, 1, 0], power = 1) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = dt;
  world.numSolverIterations = 10;
  world.integrationParameters.maxCcdSubsteps = 3;
  const friction = (shape) => shape.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply);
  world.createCollider(
    friction(RAPIER.ColliderDesc.cuboid(50, 0.05, 50).setTranslation(0, -0.05, 0).setFriction(1.1)),
  );
  const pieces = layout(stage, supports);
  const launch = stage < 2 && target ? trajectory(target, power) : null;
  const total = pieces.length;
  if (launch) pieces.push(launch.shot);
  const bodies = pieces.map((p) => {
    const [x, y, z, w] = p.quaternion;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(...p.position)
        .setRotation({ x, y, z, w })
        .setLinearDamping(p.kind === 'shot' ? 0 : 0.5)
        .setAngularDamping(0.5)
        .setCcdEnabled(true),
    );
    const shape =
      p.kind === 'ball'
        ? RAPIER.ColliderDesc.ball(0.36)
        : p.kind === 'king'
          ? RAPIER.ColliderDesc.cylinder(0.55, 0.33)
          : RAPIER.ColliderDesc.cuboid(0.9, 0.01, 1.4);
    const mass = { king: 0.22, ball: 0.32, shot: 0.1, card: 0.1 }[p.kind];
    world.createCollider(friction(shape.setFriction(1).setMass(mass)), body);
    if (p.kind === 'shot') {
      const [vx, vy, vz] = launch.velocity;
      body.setLinvel({ x: vx, y: vy, z: vz }, true);
    }
    return body;
  });
  const pose = pieces.map((p) => ({ ...p }));
  const fallen = new Set();
  const speeds = bodies.map(() => 0);
  let tick = 0,
    reason = '';
  return {
    pose,
    step() {
      if (stage === 3 && tick >= 48 && tick < 340) {
        const pos = bodies[0].translation();
        const ray = new RAPIER.Ray({ x: pos.x, y: pos.y + 0.2, z: pos.z }, { x: -1, y: 0, z: 0 });
        const shield = world.castRay(ray, 6, true, undefined, undefined, undefined, bodies[0]);
        bodies.forEach((body, i) => {
          if (i === 0 && shield) return;
          const p = body.translation();
          body.applyImpulseAtPoint(
            { x: (i === 0 ? 2.1 : 0.055) * dt, y: 0, z: 0 },
            { ...p, y: p.y + 0.38 },
            true,
          );
        });
      }
      world.step();
      tick++;
      if (stage === 2)
        world.contactPair(bodies[0].collider(0), bodies.at(-1).collider(0), (m) => {
          if (m.numSolverContacts()) reason ||= 'hit';
        });
      let impact = 0;
      bodies.forEach((body, i) => {
        const { x, y, z } = body.translation(),
          q = body.rotation(),
          v = body.linvel();
        const speed = Math.hypot(v.x, v.y, v.z);
        impact = Math.max(impact, speeds[i] - speed);
        speeds[i] = speed;
        const p = pose[i];
        p.position = [x, y, z];
        p.quaternion = [q.x, q.y, q.z, q.w];
        const up = rotate(p.quaternion, [0, 1, 0])[1];
        if (p.kind === 'king') {
          if (up < 0.7) reason ||= 'tipped';
          if (Math.hypot(x, z) > safetyRadius) reason ||= 'outside';
        }
        if (stage < 2 && p.kind === 'card') {
          const [ox, oy, oz] = pieces[i].position;
          if (
            (Math.abs(rotate(pieces[i].quaternion, [0, 1, 0])[1]) < 0.7 && Math.abs(up) > 0.82) ||
            oy - y > 0.8 ||
            Math.hypot(x - ox, z - oz) > 1.6
          )
            fallen.add(i);
        }
      });
      const percent = Math.round((100 * fallen.size) / total);
      return {
        tick,
        impact,
        reason,
        total,
        fallen: fallen.size,
        percent,
        won: stage === 0 ? fallen.size > 0 : stage === 1 ? percent >= goal : !reason,
        done: tick >= 540 || (reason !== '' && tick >= 240),
      };
    },
    dispose: () => world.free(),
  };
}
