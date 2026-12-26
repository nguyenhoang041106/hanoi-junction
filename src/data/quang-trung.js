// Starting design: Quang Trung - Lê Trọng Tấn - Văn Khê, Hà Đông, Hanoi.
//
// Published in the study named in tran-thai-tong.js, Tables 6 and 7: turning
// counts, widths, green times, cycle length, right turns without a signal.
//
// The study contradicts itself on the lanes of the side roads: 2 in one
// column, 3 and 4 in the next. It also gives the left turn from Văn Khê its
// green together with traffic from Quang Trung, which would cross it.

export const quangTrung = {
  id: 'quang-trung',
  name: 'Quang Trung – Lê Trọng Tấn – Văn Khê',
  about: 'Hà Đông, Hanoi. Traffic counts, lane widths and green times from a published 2025 study (Nguyen Van Bich and others); the rest is assumed.',
  assumed: [
    'Which lane serves which turn, the median, the corners and the right angles.',
    'Side roads with 3 lanes in and 4 out. The study gives these widths, but also says 2 lanes.',
    'All lanes 3.5 m wide. The study has 3.25 to 3.75 m.',
    'The left turn from Văn Khê goes with the straight traffic of the side roads. In the study it goes beside traffic that crosses it.',
    '3 s yellow and 1 s all red, which makes the round 142 s instead of 143 s.',
  ],
  traffic: 40,
  ideas: [
    { name: 'No left from Quang Trung (south) and Lê Trọng Tấn', ban: ['A.left', 'C.left'] },
    { name: 'No left from Quang Trung', ban: ['A.left', 'B.left'] },
  ],
  laneWidth: 3.5,
  curbRadius: 9,
  approachLength: 150,
  exitLength: 80,
  arms: {
    A: { side: 'south', street: 'Quang Trung (from Nguyễn Trãi)', median: 2.0, lanesOut: 4, lanes: ['left', 'through', 'through', 'through+right'] },
    B: { side: 'north', street: 'Quang Trung (from Yên Nghĩa)', median: 2.0, lanesOut: 4, lanes: ['left', 'through', 'through', 'through+right'] },
    C: { side: 'east', street: 'Lê Trọng Tấn', median: 1.0, lanesOut: 4, lanes: ['left', 'left+through', 'through+right'] },
    D: { side: 'west', street: 'Văn Khê', median: 1.0, lanesOut: 4, lanes: ['left+through', 'through', 'through+right'] },
  },
  signal: {
    yellow: 3,
    allRed: 1,
    free: ['A.right', 'B.right', 'C.right', 'D.right'],
    phases: [
      { green: 45, movements: ['C.left', 'C.through', 'D.left', 'D.through'] },
      { green: 45, movements: ['A.left', 'A.through'] },
      { green: 40, movements: ['B.left', 'B.through'] },
    ],
  },
  // Vehicles an hour outside the rush hour. Coaches are counted here as buses.
  demand: {
    'A.right': { motorbike: 460, car: 224, truck: 8, bus: 4 },
    'A.through': { motorbike: 2204, car: 328, truck: 40, bus: 76 },
    'A.left': { motorbike: 248, car: 48, truck: 0, bus: 4 },
    'B.right': { motorbike: 224, car: 112, truck: 56, bus: 28 },
    'B.through': { motorbike: 2148, car: 384, truck: 60, bus: 56 },
    'B.left': { motorbike: 780, car: 164, truck: 56, bus: 28 },
    'C.right': { motorbike: 780, car: 252, truck: 132, bus: 0 },
    'C.through': { motorbike: 1036, car: 168, truck: 128, bus: 32 },
    'C.left': { motorbike: 640, car: 188, truck: 12, bus: 4 },
    'D.right': { motorbike: 276, car: 80, truck: 8, bus: 8 },
    'D.through': { motorbike: 796, car: 420, truck: 148, bus: 0 },
    'D.left': { motorbike: 304, car: 52, truck: 56, bus: 12 },
  },
};
