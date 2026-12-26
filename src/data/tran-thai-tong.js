// Starting design: Trần Thái Tông - Duy Tân, Cầu Giấy, Hanoi.
//
// Published: turning counts, number and width of lanes, green times, cycle
// length and the fact that right turns have no signal.
//   Nguyen Van Bich et al. (2025), "Research on traffic organisation to
//   prohibit left turn at signalised intersections in Hanoi", Journal of
//   Science and Technology in Civil Engineering 19(2), 1-17, Tables 2 to 4.
//   https://doi.org/10.31814/stce.huce2025-19(2)-01
//
// Assumed here: arms at right angles, number of lanes going out, which lane
// serves which turn, medians, corner radius, and how the 12 s of the cycle
// that the paper leaves unexplained are split into yellow and all-red.

export const tranThaiTong = {
  id: 'tran-thai-tong',
  name: 'Trần Thái Tông – Duy Tân',
  about: 'Cầu Giấy, Hanoi. Traffic counts, lanes and green times from a published 2025 study (Nguyen Van Bich and others); the rest is assumed.',
  assumed: [
    'Which lane serves which turn, the lanes going out, the medians, the corners and the right angles.',
    '3 s yellow and 1 s all red, to fill the published round of 142 s.',
    'The 36 bicycles an hour of the count ride as motorbikes.',
  ],
  traffic: 30,
  ideas: [
    { name: 'No left from the side roads', ban: ['C.left', 'D.left'] },
    { name: 'No left from Trần Thái Tông', ban: ['A.left', 'B.left'] },
  ],
  laneWidth: 3.5,
  curbRadius: 9,
  approachLength: 150,
  exitLength: 80,
  arms: {
    A: { side: 'south', street: 'Trần Thái Tông (south)', median: 1.0, lanesOut: 3, lanes: ['left', 'through', 'through+right'] },
    B: { side: 'north', street: 'Trần Thái Tông (north)', median: 1.0, lanesOut: 3, lanes: ['left', 'through', 'through+right'] },
    C: { side: 'east', street: 'Thành Thái', median: 0.4, lanesOut: 2, lanes: ['left+through', 'through+right'] },
    D: { side: 'west', street: 'Duy Tân', median: 0.4, lanesOut: 2, lanes: ['left+through', 'through+right'] },
  },
  signal: {
    yellow: 3,
    allRed: 1,
    // Movements that never face a red light.
    free: ['A.right', 'B.right', 'C.right', 'D.right'],
    phases: [
      { green: 45, movements: ['A.left', 'B.left'] },
      { green: 45, movements: ['C.left', 'C.through', 'D.left', 'D.through'] },
      { green: 40, movements: ['A.through', 'B.through'] },
    ],
  },
  // Vehicles an hour. The paper's bicycles (36 in all) are counted here as
  // motorbikes, and its coaches as buses.
  demand: {
    'A.right': { motorbike: 2380, car: 324, truck: 32, bus: 0 },
    'A.through': { motorbike: 4608, car: 604, truck: 12, bus: 4 },
    'A.left': { motorbike: 1016, car: 132, truck: 0, bus: 4 },
    'B.right': { motorbike: 2136, car: 272, truck: 8, bus: 0 },
    'B.left': { motorbike: 448, car: 60, truck: 4, bus: 0 },
    'B.through': { motorbike: 4012, car: 680, truck: 4, bus: 16 },
    'C.right': { motorbike: 444, car: 60, truck: 4, bus: 4 },
    'C.through': { motorbike: 1792, car: 156, truck: 0, bus: 4 },
    'C.left': { motorbike: 1432, car: 288, truck: 0, bus: 12 },
    'D.right': { motorbike: 712, car: 124, truck: 0, bus: 4 },
    'D.through': { motorbike: 980, car: 184, truck: 0, bus: 0 },
    'D.left': { motorbike: 320, car: 160, truck: 4, bus: 0 },
  },
};
