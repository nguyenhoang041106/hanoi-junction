# Hanoi junction

A browser simulation of motorbike-heavy traffic at a signalised junction in Hanoi. Every motorbike, car, bus and truck is simulated on its own, and the page shows how long vehicles from each road wait.

![The junction from above](docs/junction.png)

## Open it

Build the page once with `node tools/build.mjs` (Node 20 or later) and open `dist/hanoi-junction.html`. It is one file that needs no internet and no installation.

- Pause, or run 2, 4 or 8 times faster.
- Drag to move the map, scroll to zoom.
- Set the amount of traffic, from 10% to 100% of the published count.
- The same traffic number always gives exactly the same traffic.

## What it models

- The junction Trần Thái Tông – Duy Tân in Cầu Giấy, with turning counts, lanes and green times from a study published in 2025.
- Motorbikes that do not keep to lanes. About twice a second each rider compares a few positions across the road and takes the one that promises the most speed. Filtering between cars and gathering at the front of a red light follow from that rule.
- Left turns through oncoming traffic, right turns without a signal, and riders who step back when they end up nose to nose.
- The wait of each vehicle: the time from the edge of the map until it leaves, minus the time the same vehicle needs with an empty road and green lights. Time spent queueing beyond the edge of the map counts.

## How far to trust it

The numbers are good for understanding how the model behaves. They are not a prediction for the real junction.

- **It lets too little traffic through.** The model serves about 25 to 30% of the published count (23,440 vehicles an hour) before queues keep growing. The study's own simulation reports 18,480 vehicles an hour. The page therefore starts at 25%.
- **Waits have not been compared with measured waits** at the real junction, because no published measurement was found.
- Hanoi riders also run red lights, stop beyond the line and use the pavement. None of that is modelled, and there are no pedestrians.
- Some values, such as the space riders keep to the side, are assumptions. [docs/SOURCES.md](docs/SOURCES.md) lists which are published and which are assumed.

## Checks

`npm install`, then `npm test` runs 50 tests. The main ones:

- no two vehicles ever cover the same ground, also in heavily overloaded traffic, and none disappears
- the same number gives exactly the same run
- the delay of a single car at a red light agrees with the laws of motion within 1.5 s
- the delay at a simple signal agrees with Webster's formula within 15% (the model comes out 8 to 9% higher)
- the average wait agrees with a separate count of vehicles in the system (Little's law)
- two traffic jams that once locked the junction up for good stay solved
- the page itself is opened and operated in jsdom

## Layout

- `src/sim` the traffic engine, which knows nothing about the screen
- `src/app` the page and the drawing
- `src/data` the junction
- `tools/build.mjs` puts everything into one HTML file, `tools/picture.mjs` draws a picture without a browser

MIT licence.
