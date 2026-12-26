# Where the numbers come from

"Assumed" means chosen for this project because it looked reasonable, not measured.

## The junction

Nguyen Van Bich, Nguyen Ngoc Son, Pham Quang Thai, Nguyen Van Minh, Vu Minh Tam (2025), "Research on Traffic Organisation to Prohibit Left Turn at Signalised Intersections in Hanoi", Journal of Science and Technology in Civil Engineering 19(2), 1-17. https://doi.org/10.31814/stce.huce2025-19(2)-01

| Value | Status |
| --- | --- |
| Vehicles an hour for each turn and type (23,440 in all) | Published. The paper does not give the date or hour of the count. |
| 3, 3, 2 and 2 incoming lanes, 3.5 m wide | Published |
| Cycle of 142 s, greens of 45, 45 and 40 s, right turns without a signal | Published |
| 3 s yellow and 1 s all red between greens | Assumed, to fill the rest of the cycle |
| Which lane serves which turn, outgoing lanes, medians, corner radius, right-angled arms | Assumed |
| Arrivals at random moments | Assumed |
| Drivers whose turn is banned drive on, turn back 250 m past the stop line in 10 s, and come in again | Assumed. How many real drivers would do that, or take another street, is not known here. |

## Vehicles and drivers

| Value | In the model | Published | Source |
| --- | --- | --- | --- |
| Motorbike size | 1.9 x 0.8 m | 1.9 x 0.8 m | Nguyen and Hanaoka 2013 |
| Motorbike speed on a free road | 30 km/h, spread 4 | 30 km/h average (Ho Chi Minh City); 21 km/h average while driving and 36 km/h at the 95th percentile (Hanoi) | Nguyen and Hanaoka 2013; Nguyen Thi Yen Lien and others 2022 |
| Motorbike acceleration | 1.8 m/s² at most | 1.06 m/s² at the 95th percentile, 2.41 at most | Nguyen Thi Yen Lien and others 2022 |
| Time gap of riders | 0.45 s | 0.5 s reaction time | Nguyen and Hanaoka 2013 |
| Steering angle on the move | 0.25 rad motorbikes, 0.15 rad cars | the same | Shiomi and others 2013 (Hanoi) |
| Steering angle of motorbikes below 2 m/s | 0.5 rad | | Assumed |
| Side room of a motorbike when passing | 0.12 m plus 0.035 s x speed | 1.8 m between riders side by side at 30 km/h | Adjusted so that the flow over the stop line comes near the measured one below; much tighter than the published value |
| Cars, buses and trucks: size, speed, acceleration, gaps | see `src/sim/vehicles.js` | | Assumed |
| How often riders choose a new place, how far they look ahead | see `src/sim/filtering.js` | | Assumed |

- Nguyen Thi Yen Lien and others (2022), real-world driving characteristics of motorcycles in Hanoi, Transport and Communications Science Journal 73(4). https://tcsj.utc.edu.vn/index.php/tcgtvt/article/download/1242/875
- Nguyen and Hanaoka (2013), safety spaces for overtaking movements in motorcycle traffic flow, Proceedings of the Eastern Asia Society for Transportation Studies 9. https://easts.info/on-line/proceedings/vol9/PDF/P357.pdf
- Shiomi and others (2013), modeling mixed traffic flow with motorcycles based on discrete choice approach, Proceedings of the Eastern Asia Society for Transportation Studies 9. https://easts.info/on-line/proceedings/vol9/PDF/P318.pdf

## Methods

- Car following: the Intelligent Driver Model, Treiber, Hennecke and Helbing (2000), Physical Review E 62, 1805.
- Delay formula used as a check: Webster (1958), Traffic signal settings, Road Research Technical Paper 39.

## Left out

Red-light running: a survey at 31 Hanoi junctions in 2021 reported a rate of 16.4% (Nguyen-Phuoc and others 2024, Accident Analysis and Prevention 208, 107762). The model has none.

## Flow over the stop line

Nguyen Huynh Duc and Boltze (2016), "Saturation Flow Rate Analysis at Signalized Intersections for Mixed Traffic Conditions in Motorcycle Dependent Cities", Transportation Research Procedia 15. https://www.sciencedirect.com/science/article/pii/S2352146516305907

They counted at 11 junctions in Ho Chi Minh City and give the flow of an approach of width W metres, for greens longer than 16 s, as 42W³ - 642W² + 4976W motorbike units an hour. A car counts as 5.35 units and a bus as 13.81. The exponents were unreadable in the text used here; they were read so that the formula gives the paper's own example of about 11,300 units for 3.5 m.

- The time gaps and side room in the table above were adjusted until the model came near this rate. It now lets through 83 to 95% of it (`tests/flow.test.js`). So this is a fit to Ho Chi Minh City, not independent evidence.
- By the same formula the counted traffic at Trần Thái Tông - Duy Tân does not fit into the published green times. Straight on from the south, 40 s of green in 142 s over 7 m carry about 5,000 units an hour, and about 7,960 were counted. Either the riders use more of the road than their lanes, or the flow there is higher than in the formula. The model does not settle which.
