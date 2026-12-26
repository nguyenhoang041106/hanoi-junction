# Progress

For whoever continues this project. It was built in six batches.

| Batch | Contents | State |
| --- | --- | --- |
| 1 | A junction with motorbikes, cars, buses and working lights, watchable in the browser | done |
| 2 | Hanoi riding (filtering, gathering at the front, left turns through oncoming traffic); waiting times measured and checked | done |
| 3 | Change the lights, lanes and turns on the page | done |
| 4 | Compare two designs side by side with the same traffic | done |
| 5 | Speed, looks, ready-made junctions | done |
| 6 | Fresh review, fixes, guide | done |

## State after batch 6

- Version 1.0.0. All six batches are done. `npm install`, `npm test` (173 tests, three to four minutes), `npm run build` (writes `hanoi-junction.html`), `node tools/guide.mjs` (writes `dist/guide.html`).
- The page is tested in jsdom, which operates it but does not lay it out. Version 1.0.0 was also opened in headless Chromium on Linux at 1366x768: night view, the three junctions, the editor, the side-by-side view and a short measurement (about 20 seconds on 4 cores) worked without errors. Not tried in a real browser: Windows, a phone, the thorough measurement, and the ready-made left-turn bans.
- Starting traffic is what each junction carries with steady waits: 30%, 40% and 20% of the published count. At 35%, 50% and 25% the waits still grew after 50 minutes.
- Measuring uses web workers made from the text of the page itself (`src/app/team.js`, `src/app/worker.js`), one processor less than the computer has, eight at most. Where workers are refused, break down or stay silent, the page finishes the work alone. The figures are the same either way, and tests compare them.

What the review found, all fixed with a test that failed before:

- A banned right turn made the page freeze: the free travel time of the detour came out below zero.
- Traffic numbers next to each other shared part of their random numbers, so the pairs of a comparison were not independent and the 95% range came out too narrow.
- The editor lost a click that followed typing, and gave the keyboard focus away when it redrew itself.
- The list of changes left out right turns that went under the lights.
- Several more kinds of jam: a rider at the tail of a turning bus, riders right behind a car that has to go back, a car and a bus that turn right side by side, a rider between a bus and a car, and a rider between the kerb and the front corner of a car.

Runs that looked for jams: 228 runs of 15 to 20 minutes with the finished code did not lock up: the three junctions and their ready-made changes at the starting traffic and above it, all greens 40% shorter or longer, and 60 random designs.

## Known limits

- The simulated junction can still lock up in an unusual design. One known case: four lanes that all turn left, opposite another road that also turns left. Vehicles left over after a measurement are reported under the result, so it does not stay hidden.
- At full traffic about 15,700 vehicles an hour get through at Trần Thái Tông (study's simulation 18,480, count 23,440). What holds it back most: left turns through oncoming traffic from Thành Thái and Duy Tân, and right turns that share a lane with straight-on traffic.
- An average counts only vehicles that have left. While queues grow it is too low, and the page warns when more than 20 vehicles queue outside the map.
- A lane must lead into a lane on the far side. Without that rule some narrowed roads locked up inside the junction, because vehicles do not merge there. `problems()` refuses such designs.
- No turning back (U-turn) at the junction itself.

## Good to know

- A design is plain data (`src/data/`). A new junction needs a file there and a place in `src/data/junctions.js`; the tests in `tests/ready-made.test.js` then check it too. `src/design/edit.js` turns it into a draft for the controls, checks it and builds the changed design.
- Arrivals use one random stream for each turn and type, so two designs get exactly the same traffic.
- Conflicts are found from the shapes of the paths. Nothing is listed by hand.
- A lock-up is easiest to find by listing vehicles whose `stuck` is above 150 s, and the vehicles that touch them (`pinnedBy`).
