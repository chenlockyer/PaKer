import assert from 'node:assert/strict';
import {
  initTable,
  simulate,
  support,
  roof,
  shield,
  castle,
  valid,
  trajectory,
} from '../physics/firstSteps.mjs';

await initTable();
function run(...args) {
  const table = simulate(...args);
  try {
    for (let i = 0; i < 540; i++) {
      const result = table.step();
      if (result.done) return result;
    }
    assert.fail('trial did not finish');
  } finally {
    table.dispose();
  }
}

for (const stage of [0, 1]) {
  const cards = castle(stage);
  const idle = simulate(stage, [], null);
  try {
    for (let i = 0; i < 1200; i++) assert.equal(idle.step().fallen, 0);
  } finally {
    idle.dispose();
  }
  assert.equal(run(stage, [], [0, 1, 0]).total, cards.length);
}
assert.ok(run(0, [], [-2.25, 1, 1]).won);
assert.ok(run(0, [], [2.25, 1, 1]).won);
assert.equal(run(0, [], [0, 1, 0]).won, false); // Through the open gate
assert.ok(trajectory([1, 1, 1], 0.8).velocity[0] > 0);
const base = run(1, [], [0, 1, 0]);
assert.ok(base.won && base.percent >= 90);
assert.ok(run(1, [], [0, 6, 0]).percent < base.percent);
assert.equal(run(2, []).reason, 'hit');
assert.ok(valid(roof[0], [roof[1]]));
assert.ok(!valid(roof[0], roof));
assert.ok(!valid(support(0, 0, 0), []));
const saved = structuredClone(roof);
for (let i = 0; i < 10; i++) {
  assert.deepEqual(run(1, [], [0, 1, 0]), base);
  assert.ok(run(2, roof).won);
}
assert.deepEqual(roof, saved);
assert.equal(run(3, []).won, false);
assert.ok(run(3, shield).won);
assert.equal(
  run(
    3,
    shield.map((p) => ({ ...p, position: [p.position[0], p.position[1], 3] })),
  ).won,
  false,
);
console.log('3D trials passed: 10s stability, gate opening, tower, king, collisions, wind depth, 10 retries.');
