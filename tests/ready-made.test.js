import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { junctions } from '../src/data/junctions.js';
import { draftOf, problems, buildDesign, activeSteps, banTurns } from '../src/design/edit.js';
import { overlappingPairs } from './helpers.js';

const byId = Object.fromEntries(junctions.map((j) => [j.id, j]));
const total = (arm) => Object.values(arm).reduce((a, b) => a + b, 0);

test('three measured junctions are ready to pick, each with its source and what is assumed', () => {
  assert.deepEqual(junctions.map((j) => j.id), ['tran-thai-tong', 'quang-trung', 'vo-chi-cong']);
  for (const j of junctions) {
    assert.ok(j.name && j.about);
    assert.ok(j.assumed.length >= 3);
    assert.ok(j.traffic >= 10 && j.traffic <= 100);
    assert.ok(j.ideas.length >= 1);
  }
});

test('the counts add up to the figures of the study', () => {
  const sum = (id, arm) => Object.entries(byId[id].demand).filter(([m]) => m[0] === arm).reduce((n, [, types]) => n + total(types), 0);
  // Added by hand from Table 7 and Table 15; the U-turns of Table 15 (984 and 104) are left out.
  assert.deepEqual(['A', 'B', 'C', 'D'].map((arm) => sum('quang-trung', arm)), [3644, 4096, 3372, 2160]);
  assert.deepEqual(['A', 'B', 'C', 'D'].map((arm) => sum('vo-chi-cong', arm)), [8230, 4107, 7115, 3306]);
});

for (const j of junctions) {
  test(`${j.name} can be edited and comes back unchanged`, () => {
    const draft = draftOf(j);
    assert.deepEqual(problems(j, draft), []);
    assert.deepEqual(buildDesign(j, draft), j);
  });

  for (const idea of j.ideas) {
    test(`${j.name}, ${idea.name}: a plan that can run, without the banned turns`, () => {
      const draft = draftOf(j);
      banTurns(draft, idea.ban);
      assert.deepEqual(problems(j, draft), []);
      const design = buildDesign(j, draft);
      for (const m of idea.ban) {
        const [arm, turn] = m.split('.');
        assert.ok(design.arms[arm].lanes.every((lane) => lane && !lane.split('+').includes(turn)), m);
        assert.ok(design.signal.phases.every((p) => !p.movements.includes(m)), m);
      }
    });
  }

  test(`${j.name} serves its starting traffic, with no overlap and nobody stuck`, () => {
    const sim = new Simulation(j, { seed: 2, scale: j.traffic / 100 });
    while (sim.time < 360) {
      sim.step();
      if (sim.steps % 30) continue;
      assert.deepEqual(overlappingPairs(sim.vehicles), []);
      for (const v of sim.vehicles) assert.ok(v.enteredAt === Infinity || v.stuck <= sim.signal.cycle, `vehicle ${v.id} (${v.movement.key})`);
    }
    assert.ok(sim.waitingToEnter() < 20, `${sim.waitingToEnter()} cannot get in`);
    const arms = new Set(sim.finished.map((f) => f.movement));
    assert.deepEqual([...arms].sort(), Object.keys(j.demand).sort());
  });
}

test('banning a turn leaves a lane that only served it to the traffic beside it', () => {
  const j = byId['tran-thai-tong'];
  const draft = draftOf(j);
  banTurns(draft, ['A.left', 'B.left']);
  assert.deepEqual(draft.arms.A.lanes, [['through'], ['through'], ['through', 'right']]);
  assert.equal(activeSteps(draft).length, 2, 'the step for left turns is skipped');
});
