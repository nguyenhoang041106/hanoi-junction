# Hanoi junction

A browser simulation of motorbike-heavy traffic at a signalised junction in Hanoi. Every motorbike, car, bus and truck is simulated on its own, and the page shows how long vehicles from each road wait.

![The junction from above](docs/junction.png)

## Open it

On GitHub, press **Code**, then **Download ZIP**, and unpack it. Double-click `hanoi-junction.html`: it is one file that opens in the browser and needs no internet and no installation. The guide, `docs/guide.html`, opens the same way and explains the controls and what the figures mean.

After a change to the code, `npm run build` (Node 20 or later) builds the page again, and a test fails while it is out of date. `node tools/guide.mjs` writes the guide with its pictures as one file, `dist/guide.html`.

- Pick one of three Hanoi junctions with published traffic counts: Trần Thái Tông – Duy Tân, Quang Trung – Lê Trọng Tấn – Văn Khê, and Võ Chí Công – Xuân La. The page lists what is assumed for each.
- Pause, or run 2, 4 or 8 times faster.
- Switch between day and night.
- Drag to move the map, scroll to zoom.
- Set the amount of traffic, from 10% to 100% of the published count.
- **Change the junction** opens a panel with the lights, lanes and turns. Two ready-made changes ban left turns with one press. For your own design, set the green times, choose which arrows go in each step, reorder, add or remove steps, add or remove lanes, and allow or ban turns. A plan that cannot work is refused, with the reason: for example two crossing roads with green at once, or a lane that has nowhere to go on.
- The same traffic number always gives exactly the same traffic.
- **Compare two designs** puts two junctions next to each other with exactly the same vehicles arriving. Each side can be changed on its own, or copied from the other. **Measure** then runs both several times and says which one makes people wait less, or that the difference may be chance. The runs are shared among the processors of your computer; where the browser does not allow that, the page calculates them one after the other.

![The same junction at night](docs/night.png)

![Left the real junction, right the same junction without left turns from Trần Thái Tông](docs/two-designs.png)

## What it models

- Three junctions in Cầu Giấy, Hà Đông and Tây Hồ, with turning counts, lanes and green times from a study published in 2025.
- Motorbikes that do not keep to lanes. About twice a second each rider compares a few positions across the road and takes the one that promises the most speed. Filtering between cars and gathering at the front of a red light follow from that rule.
- Left turns through oncoming traffic, right turns without a signal, and riders who step back when they end up nose to nose.
- A banned turn does not make its traffic vanish. Those drivers go on, turn back 250 m further along, come in again from another side and finish their way. The detour, about 500 m there and back and a little over a minute, counts as waiting. The distance is an assumption.
- The wait of each vehicle: the time from the edge of the map until it leaves, minus the time the same vehicle needs with an empty road and green lights. Time spent queueing beyond the edge of the map counts.

## How far to trust it

The numbers are good for understanding how the model behaves. They are not a prediction for the real junction.

- **It cannot carry the full published count.** At 100%, about 15,700 of the 23,440 counted vehicles an hour get through at Trần Thái Tông, 10,500 of 13,272 at Quang Trung and 17,300 of 22,758 at Võ Chí Công. The study's own simulation reports 18,480 at the first one. The page therefore starts at 30%, 40% and 20% of the count, where the waits stayed steady in runs of 50 minutes; at 35%, 50% and 25% they kept growing. So judge a design by how it compares with another one at the same traffic, not by its absolute numbers.
- **The flow over the stop line was fitted** to measurements in Ho Chi Minh City, not in Hanoi, and reaches 83 to 95% of them.
- **Waits have not been compared with measured waits** at the real junction, because no published measurement was found.
- Hanoi riders also run red lights, stop beyond the line and use the pavement. None of that is modelled, and there are no pedestrians.
- Some values, such as the space riders keep to the side, are assumptions. [docs/SOURCES.md](docs/SOURCES.md) lists which are published and which are assumed.

## Checks

`npm install`, then `npm test` runs 173 tests in three to four minutes. The tests need Node 22.22.2, 24.15, 26 or later. The main ones:

- no two vehicles ever cover the same ground, also in heavily overloaded traffic, and none disappears
- the same number gives exactly the same run
- the delay of a single car at a red light agrees with the laws of motion within 1.5 s
- the delay at a simple signal agrees with Webster's formula within 15% (the model comes out 8 to 10% higher)
- the average wait agrees with a separate count of vehicles in the system (Little's law)
- junctions put together at random with the controls run without an overlap or a vehicle stuck inside
- banned turns: every driver still arrives, is counted once, and waits longer by about the detour
- a design changed on the page runs exactly like the same design without the page
- a comparison counts the same vehicles on both sides and forgets none, gives exactly zero for two equal designs, and agrees with plain runs and with a paired t-test worked out by hand
- for one lane of cars, the gain from 20 s more green agrees with Webster's formula (measured 14.7 s, formula 16.4 s)
- a comparison shared among several processors gives exactly the figures of one, also when a processor drops out half way
- in the picture, no tree, lamp or parked motorbike stands on the road
- twelve traffic jams that once locked a junction up for good stay solved
- the page itself is opened and operated in jsdom

## How a comparison is measured

Both designs get the same vehicles. After a warm-up, all vehicles that arrive within 5 minutes (short) or 10 minutes (thorough) are followed until they have left, up to 15 minutes longer. This is done with 5 or 10 different sets of traffic. The page shows the average of both designs, the difference, and the range that a paired t-test gives for it with 95% certainty. If the range includes zero, the page says that there is no clear winner.

Seven examples, measured thoroughly (10 pairs of runs, traffic number 1) at the amount of traffic each junction starts with. "Before" is the average wait at the real junction, and the difference comes with its 95% range:

| Junction and change | Before | After | Difference | Verdict |
| --- | --- | --- | --- | --- |
| Trần Thái Tông: No left from Trần Thái Tông | 51.1 s | 23.0 s | −28.0 ± 7.2 s | better |
| Trần Thái Tông: No left from the side roads | 51.1 s | 55.6 s | +4.6 ± 5.5 s | no clear winner |
| Trần Thái Tông: All green times 40% shorter | 51.1 s | 36.3 s | −14.8 ± 6.0 s | better |
| Quang Trung: No left from Quang Trung (south) and Lê Trọng Tấn | 43.2 s | 49.4 s | +6.2 ± 1.6 s | worse |
| Quang Trung: No left from Quang Trung | 43.2 s | 52.1 s | +8.9 ± 1.0 s | worse |
| Võ Chí Công: No left from Võ Chí Công | 39.7 s | 22.7 s | −17.1 ± 3.0 s | better |
| Võ Chí Công: No left from Xuân La | 39.7 s | 47.4 s | +7.6 ± 3.1 s | worse |

The study behind the counts tried three of these bans in its own simulation, with more traffic. The direction agrees: hardly any change for the side roads of Trần Thái Tông, longer travel times outside the rush hour at Quang Trung (south) and Lê Trọng Tấn, shorter ones at Võ Chí Công. That compares two simulations, not a simulation with the street.

These figures describe the model, not the real junction. The bans also rest on an assumption: drivers whose left turn is banned go another way round of about 500 m, and those streets have room for them. In reality the detour may be longer and the other streets full.

## Layout

- `src/sim` the traffic engine, which knows nothing about the screen
- `src/app` the page and the drawing
- `src/data` the ready-made junctions
- `src/design` changing a junction, the rules a design has to keep, and the comparison
- `tools/build.mjs` puts everything into one HTML file, `tools/guide.mjs` does the same for the guide, and `tools/picture.mjs` draws a picture without a browser

MIT licence.
