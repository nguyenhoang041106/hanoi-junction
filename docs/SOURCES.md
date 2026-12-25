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

## Vehicles and drivers

| Value | In the model | Published | Source |
| --- | --- | --- | --- |
| Motorbike size | 1.9 x 0.8 m | 1.9 x 0.8 m | Nguyen and Hanaoka 2013 |
| Motorbike speed on a free road | 30 km/h, spread 4 | 30 km/h average (Ho Chi Minh City); 21 km/h average while driving and 36 km/h at the 95th percentile (Hanoi) | Nguyen and Hanaoka 2013; Nguyen Thi Yen Lien and others 2022 |
| Motorbike acceleration | 1.6 m/s² at most | 1.06 m/s² at the 95th percentile, 2.41 at most | Nguyen Thi Yen Lien and others 2022 |
| Time gap of riders | 0.6 s | 0.5 s reaction time | Nguyen and Hanaoka 2013 |
| Steering angle on the move | 0.25 rad motorbikes, 0.15 rad cars | the same | Shiomi and others 2013 (Hanoi) |
| Steering angle of motorbikes below 2 m/s | 0.5 rad | | Assumed |
| Side room when passing | 0.15 m plus 0.05 s x speed | 1.8 m between riders side by side at 30 km/h | Assumed, and tighter than the published value |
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

No published figure was found for how many motorbikes a Hanoi lane lets through in an hour of green. In the model, with one type on the road and no conflicts, the straight-on traffic of one road reaches about 10,400 motorbikes an hour over the 4.7 m its riders use, or about 1,440 cars an hour for each lane.
