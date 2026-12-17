import assert from 'node:assert/strict';
import { initTable, simulate, support, roofX, castle } from '../physics/firstSteps.mjs';

await initTable();
function run(...args) {
  const table = simulate(...args);
  try {
    for (let i = 0; i < 420; i++) {
      const result = table.step();
      if (result.done) return result;
    }
    assert.fail('trial did not finish');
  } finally {
    table.dispose();
  }
}

const base = run(1, [], 1, 1);
assert.equal(base.total, castle().length);
assert.ok(base.won && base.percent >= 90);
assert.ok(run(1, [], 4, 1).percent < base.percent);
assert.equal(run(0, [], 6, 1).won, false);
assert.equal(run(2, []).reason, 'hit');
const roof = [support(-roofX, -30), support(roofX, 30)];
const saved = structuredClone(roof);
assert.ok(run(2, roof).won);
for (let i = 0; i < 10; i++) {
  assert.deepEqual(run(1, [], 1, 1), base);
  assert.ok(run(2, roof).won);
}
assert.deepEqual(roof, saved);
assert.equal(run(3, []).won, false);
assert.ok(run(3, [support(-1, 0)]).won);
assert.equal(run(3, [support(1, 0)]).won, false);
console.log('Quick play passed: aim, scoring, misses, king contact, roof, wind, ten repeat trials.');
