# Progress

For whoever continues this project. The plan has six batches; each starts only when the owner says "continue".

| Batch | Contents | State |
| --- | --- | --- |
| 1 | A junction with motorbikes, cars, buses and working lights, watchable in the browser | done |
| 2 | Hanoi riding (filtering, gathering at the front, left turns through oncoming traffic); waiting times measured and checked | done |
| 3 | Change the lights, lanes and turns on the page | next |
| 4 | Compare two designs side by side with the same traffic | |
| 5 | Speed, looks, ready-made junctions | |
| 6 | Fresh review, fixes, guide | |

## State after batch 2

- Version 0.2.0. `npm install`, `npm test` (50 tests, 2 to 4 minutes in one process), `node tools/build.mjs`.
- The page has been operated in jsdom only. It has not been opened in a real browser, so the look of the side panel is unchecked.
- Default traffic is 25% of the published count, which the junction serves steadily: 5,860 vehicles an hour, average wait 48 to 62 s in three runs of 27 minutes. At 30% queues begin to grow.
- About 45 ms of calculation for one simulated second with 800 vehicles on the road.

## Known limits

- The junction serves far less than the study's simulation (18,480 vehicles an hour). Likely reasons, not yet tested: cars keep strictly to lanes, riders wait at the line instead of beyond it, and through traffic blocks the free right turn in the shared lane.
- An average counts only vehicles that have left. While queues grow it is too low, and the page warns when more than 20 vehicles queue outside the map.
- Oncoming left turns share a green with through traffic from Thành Thái and Duy Tân, so left turners there can wait more than one cycle at 40% and above.

## Good to know for batch 3

- A design is plain data (`src/data/tran-thai-tong.js`): arms, lanes with their turns, phases, `free` movements, demand. `new Simulation(design, { seed, scale })` takes any such object, so a control on the page only has to build a changed copy and restart.
- Arrivals use one random stream for each turn and type, so two designs get exactly the same traffic.
- Conflicts are found from the shapes of the paths. Nothing is listed by hand.
- A lock-up is easiest to find by listing vehicles whose `stuck` is above 150 s, and the vehicles that touch them (`pinnedBy`).
