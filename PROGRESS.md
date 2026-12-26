# Progress

For whoever continues this project. The plan has six batches; each starts only when the owner says "continue".

| Batch | Contents | State |
| --- | --- | --- |
| 1 | A junction with motorbikes, cars, buses and working lights, watchable in the browser | done |
| 2 | Hanoi riding (filtering, gathering at the front, left turns through oncoming traffic); waiting times measured and checked | done |
| 3 | Change the lights, lanes and turns on the page | done |
| 4 | Compare two designs side by side with the same traffic | next |
| 5 | Speed, looks, ready-made junctions | |
| 6 | Fresh review, fixes, guide | |

## State after batch 3

- Version 0.3.0. `npm install`, `npm test` (89 tests, several minutes in one process), `node tools/build.mjs`.
- The page is tested in jsdom, which operates it but does not lay it out. The new panel has not been looked at in a real browser.
- Default traffic is 35% of the published count: three runs of two cycles after the warm-up served 88, 97 and 102% of what arrived, with nobody queueing beyond the map.
- 50 random designs at 60% traffic and 52 at 30% ran without an overlap or a lock-up, 5 to 7 minutes of traffic each. Five shorter ones are in the test suite.

## Known limits

- At full traffic about 13,500 vehicles an hour get through (study's simulation 18,480, count 23,440). What holds it back most: left turns through oncoming traffic from Thành Thái and Duy Tân, and right turns that share a lane with straight-on traffic.
- An average counts only vehicles that have left. While queues grow it is too low, and the page warns when more than 20 vehicles queue outside the map.
- A lane must lead into a lane on the far side. Without that rule some narrowed roads locked up inside the junction, because vehicles do not merge there. `problems()` refuses such designs.
- No turning back (U-turn) at the junction itself.

## Good to know

- A design is plain data (`src/data/tran-thai-tong.js`). `src/design/edit.js` turns it into a draft for the controls, checks it and builds the changed design.
- Arrivals use one random stream for each turn and type, so two designs get exactly the same traffic.
- Conflicts are found from the shapes of the paths. Nothing is listed by hand.
- A lock-up is easiest to find by listing vehicles whose `stuck` is above 150 s, and the vehicles that touch them (`pinnedBy`).
