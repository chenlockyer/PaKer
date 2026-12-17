import RAPIER from '@dimforge/rapier3d-compat';

let ready;
export const initTable = () => ready ??= RAPIER.init();
export const dt = 1 / 120;
export const roofX = .72;
export const goal = 90;

const block = (kind, x, y, w, h, angle = 0) => ({ kind, x, y, w, h, angle });
export const king = block('king', 0, .505, .56, 1);
export function support(x, tilt) {
  const angle = tilt * Math.PI / 180;
  return block('support', x, 1.32 * Math.cos(angle) + .06 * Math.abs(Math.sin(angle)) + .003, .12, 2.64, angle);
}

export function castle() {
  const pieces = [];
  for (let floor = 0; floor < 3; floor++) {
    const y = floor * 1.86;
    for (let i = 0; i < 3 - floor; i++) {
      const x = 2 + (i - 1 + floor / 2) * 2.3;
      for (const sign of [-1, 1]) pieces.push(block('pillar', x + sign * .75, y + .842, .22, 1.68));
      pieces.push(block('beam', x, y + 1.775, 2.28, .17));
    }
  }
  return pieces;
}

export function layout(stage, supports) {
  if (stage < 2) return castle();
  return [king, ...supports, ...(stage === 2 ? [block('ball', .18, 5.4, .8, .8)] : [])];
}

// The front view constrains depth so a pointer controls both axes without camera training.
export function simulate(stage, supports, aim = 1, power = 1) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = dt;
  world.numSolverIterations = 12;
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, .1, 2).setTranslation(0, -.1, 0).setFriction(1.6));
  const pieces = layout(stage, supports);
  if (stage < 2) pieces.push(block('shot', -6.7, aim, 1.35, .16));
  const bodies = pieces.map(p => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, 0).setRotation({ x: 0, y: 0, z: Math.sin(p.angle / 2), w: Math.cos(p.angle / 2) })
      .enabledTranslations(true, true, false).enabledRotations(false, false, true).setCcdEnabled(true));
    const shape = p.kind === 'ball' ? RAPIER.ColliderDesc.ball(.4) : RAPIER.ColliderDesc.cuboid(p.w / 2, p.h / 2, .48);
    const mass = { king: .2, ball: .65, support: .45, shot: .66 }[p.kind] ?? .22;
    world.createCollider(shape.setFriction(1.1).setMass(mass), body);
    if (p.kind === 'shot') {
      const speed = 14 + 16 * power;
      body.setLinvel({ x: speed, y: 9.81 * 5 / (2 * speed), z: 0 }, true);
    }
    return body;
  });
  const pose = pieces.map(p => ({ ...p }));
  const fallen = new Set();
  let tick = 0;
  let reason = '';
  const lastSpeed = bodies.map(() => 0);
  return {
    pose,
    step() {
      if (stage === 3 && tick >= 48 && tick < 300) {
        bodies.forEach((body, i) => {
          const { x, y } = body.translation();
          // A windward screen shields the king while it stands.
          const screened = i === 0 && pose.some(p => p.kind === 'support' && p.x < x && p.y > .75);
          if (!screened) body.applyImpulseAtPoint({ x: (i === 0 ? 1.8 : .35) * dt, y: 0, z: 0 }, { x, y: y * 1.5, z: 0 }, true);
        });
      }
      world.step();
      tick++;
    if (stage === 2) {
      world.contactPair(bodies[0].collider(0), bodies.at(-1).collider(0), manifold => {
        if (manifold.numSolverContacts()) reason ||= 'hit';
      });
    }
      let impact = 0;
      bodies.forEach((body, i) => {
        const pos = body.translation(), q = body.rotation(), v = body.linvel();
        const speed = Math.hypot(v.x, v.y);
        impact = Math.max(impact, lastSpeed[i] - speed);
        lastSpeed[i] = speed;
        const p = pose[i];
        p.x = pos.x;
        p.y = pos.y;
        p.angle = 2 * Math.atan2(q.z, q.w);
        if (p.kind === 'king') {
          if (Math.cos(p.angle) < .7) reason ||= 'tipped';
          if (Math.abs(p.x) > .9) reason ||= 'outside';
        }
        if ((p.kind === 'beam' || p.kind === 'pillar') &&
          (Math.abs(Math.sin(p.angle)) > .7 || pieces[i].y - p.y > .65 || Math.abs(p.x - pieces[i].x) > 1.5)) fallen.add(i);
      });
      const total = stage < 2 ? pieces.length - 1 : 0;
      const percent = total ? Math.round(100 * fallen.size / total) : 0;
      const lost = Boolean(reason);
      return { tick, impact, reason, lost, fallen: fallen.size, total, percent,
        won: stage === 0 ? fallen.size > 0 : stage === 1 ? percent >= goal : !lost,
        done: tick >= 420 || (lost && tick >= 240) };
    },
    dispose: () => world.free(),
  };
}
