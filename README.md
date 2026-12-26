# Hanoi junction

A browser simulation of motorbike-heavy traffic at a signalised junction in Hanoi. Every motorbike, car, bus and truck is simulated on its own, and the page shows how long vehicles from each road wait.

![The junction from above](docs/junction.png)

## Open it

Build the page once with `node tools/build.mjs` (Node 20 or later) and open `dist/hanoi-junction.html`. It is one file that needs no internet and no installation.

- Pause, or run 2, 4 or 8 times faster.
- Drag to move the map, scroll to zoom.
- Set the amount of traffic, from 10% to 100% of the published count.
- **Change the junction** opens a panel with the lights, lanes and turns. Set the green times, choose which arrows go in each step, reorder, add or remove steps, add or remove lanes, and allow or ban turns. A plan that cannot work is refused, with the reason: for example two crossing roads with green at once, or a lane that has nowhere to go on.
- The same traffic number always gives exactly the same traffic.

## What it models

- The junction Trần Thái Tông – Duy Tân in Cầu Giấy, with turning counts, lanes and green times from a study published in 2025.
- Motorbikes that do not keep to lanes. About twice a second each rider compares a few positions across the road and takes the one that promises the most speed. Filtering between cars and gathering at the front of a red light follow from that rule.
- Left turns through oncoming traffic, right turns without a signal, and riders who step back when they end up nose to nose.
- A banned turn does not make its traffic vanish. Those drivers go on, turn back 250 m further along, come in again from another side and finish their way. The detour counts as waiting. The distance is an assumption.
- The wait of each vehicle: the time from the edge of the map until it leaves, minus the time the same vehicle needs with an empty road and green lights. Time spent queueing beyond the edge of the map counts.

## How far to trust it

The numbers are good for understanding how the model behaves. They are not a prediction for the real junction.

- **It cannot serve the full published count.** At 35% (about 8,000 vehicles an hour) it serves nearly everything; at 40% queues begin to grow. At 100% about 13,500 of the 23,440 counted vehicles an hour get through, while the study's own simulation reports 18,480. The page therefore starts at 35%, so judge a design by how it compares with another one at the same traffic, not by its absolute numbers.
- **The flow over the stop line was fitted** to measurements in Ho Chi Minh City, not in Hanoi, and reaches 83 to 95% of them.
- **Waits have not been compared with measured waits** at the real junction, because no published measurement was found.
- Hanoi riders also run red lights, stop beyond the line and use the pavement. None of that is modelled, and there are no pedestrians.
- Some values, such as the space riders keep to the side, are assumptions. [docs/SOURCES.md](docs/SOURCES.md) lists which are published and which are assumed.

## Checks

`npm install`, then `npm test` runs 89 tests. The main ones:

- no two vehicles ever cover the same ground, also in heavily overloaded traffic, and none disappears
- the same number gives exactly the same run
- the delay of a single car at a red light agrees with the laws of motion within 1.5 s
- the delay at a simple signal agrees with Webster's formula within 15% (the model comes out 8 to 9% higher)
- the average wait agrees with a separate count of vehicles in the system (Little's law)
- junctions put together at random with the controls run without an overlap or a vehicle stuck inside
- banned turns: every driver still arrives, is counted once, and waits longer by about the detour
- a design changed on the page runs exactly like the same design without the page
- two traffic jams that once locked the junction up for good stay solved
- the page itself is opened and operated in jsdom

## Layout

- `src/sim` the traffic engine, which knows nothing about the screen
- `src/app` the page and the drawing
- `src/data` the junction
- `src/design` changing a junction, and the rules a design has to keep
- `tools/build.mjs` puts everything into one HTML file, `tools/picture.mjs` draws a picture without a browser

MIT licence.
