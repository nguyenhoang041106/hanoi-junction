import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { randomStream } from '../src/sim/rng.js';
import {
  draftOf, problems, buildDesign, cycleOf, addLane, removeLane, toggleArrow, setRightFree, moveStep,
} from '../src/design/edit.js';
import { overlappingPairs } from './helpers.js';

/** A junction put together at random with the controls of the page; only plans without a problem count. */
function randomDraft(seed) {
  const random = randomStream(seed, 'designs');
  const some = (list) => list[Math.floor(random() * list.length)];
  for (;;) {
    const draft = draftOf(tranThaiTong);
    for (const arm of 'ABCD') {
      for (let i = Math.floor(random() * 4); i > 0; i--) {
        some([
          () => addLane(draft, arm, 'in'), () => removeLane(draft, arm, 'in'), () => addLane(draft, arm, 'out'), () => removeLane(draft, arm, 'out'),
          () => toggleArrow(draft, arm, Math.floor(random() * draft.arms[arm].lanes.length), some(['left', 'through', 'right'])),
        ])();
      }
    }
    if (random() < 0.3) setRightFree(draft, false);
    if (random() < 0.3) moveStep(draft, 0, 1);
    for (const step of draft.steps) step.green = 15 + Math.floor(random() * 40);
    if (!problems(tranThaiTong, draft).length) return draft;
  }
}

for (const seed of [1, 2, 3, 4, 5]) {
  test(`random junction ${seed} runs without an overlap and without a vehicle stuck inside`, () => {
    const draft = randomDraft(seed);
    const sim = new Simulation(buildDesign(tranThaiTong, draft), { seed, scale: 0.3 });
    const longest = Math.max(70, cycleOf(tranThaiTong, draft));
    while (sim.time < 300) {
      sim.step();
      if (sim.steps % 20) continue;
      assert.deepEqual(overlappingPairs(sim.vehicles), []);
      for (const v of sim.vehicles) assert.ok(v.enteredAt === Infinity || v.stuck <= longest, `vehicle ${v.id} (${v.movement.key}) stuck at ${sim.time.toFixed(0)} s`);
    }
    assert.ok(sim.finished.length > 200, `only ${sim.finished.length} left`);
  });
}
