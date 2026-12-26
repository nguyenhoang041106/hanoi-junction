// Starting design: Võ Chí Công - Xuân La, Tây Hồ, Hanoi.
//
// Published in the study named in tran-thai-tong.js, Tables 14 and 15: turning
// counts, number and width of lanes, green times, cycle length, right turns
// without a signal.
//
// The published greens add up to more than the published cycle of 162 s, so
// some must run at the same time. They fit when both directions of Võ Chí Công
// go straight on together and turn left together.

export const voChiCong = {
  id: 'vo-chi-cong',
  name: 'Võ Chí Công – Xuân La',
  about: 'Tây Hồ, Hanoi. Traffic counts, lanes and green times from a published 2025 study (Nguyen Van Bich and others); the rest is assumed.',
  assumed: [
    'Which lane serves which turn, the median, the corners and the right angles.',
    'All lanes 3.6 m wide. The study has 3.1 to 4.1 m.',
    'Both directions of Võ Chí Công have green together, 85 s straight on and then 35 s left. The study has 78 s and 28 s for traffic from the Nhật Tân bridge.',
    '3 s yellow and 1 s all red, which makes the round 166 s instead of 162 s.',
    'Nobody turns back at the junction itself. The study counted 1,088 such vehicles an hour, which are left out.',
  ],
  traffic: 25,
  ideas: [
    { name: 'No left from Võ Chí Công', ban: ['A.left', 'C.left'] },
    { name: 'No left from Xuân La', ban: ['B.left', 'D.left'] },
  ],
  laneWidth: 3.6,
  curbRadius: 10,
  approachLength: 150,
  exitLength: 80,
  arms: {
    A: { side: 'south', street: 'Võ Chí Công (from Láng)', median: 3.0, lanesOut: 5, lanes: ['left', 'through', 'through', 'through', 'through+right'] },
    B: { side: 'east', street: 'Xuân La (from Ring Road 1)', median: 0.4, lanesOut: 2, lanes: ['left+through', 'through+right'] },
    C: { side: 'north', street: 'Võ Chí Công (from Nhật Tân bridge)', median: 3.0, lanesOut: 5, lanes: ['left', 'through', 'through', 'through', 'through+right'] },
    D: { side: 'west', street: 'Xuân La (from Xuân Đỉnh)', median: 0.4, lanesOut: 2, lanes: ['left+through', 'through+right'] },
  },
  signal: {
    yellow: 3,
    allRed: 1,
    free: ['A.right', 'B.right', 'C.right', 'D.right'],
    phases: [
      { green: 34, movements: ['B.left', 'B.through', 'D.left', 'D.through'] },
      { green: 85, movements: ['A.through', 'C.through'] },
      { green: 35, movements: ['A.left', 'C.left'] },
    ],
  },
  // Vehicles an hour outside the rush hour. Coaches are counted here as buses.
  demand: {
    'A.right': { motorbike: 396, car: 113, truck: 4, bus: 2 },
    'A.through': { motorbike: 4687, car: 1888, truck: 58, bus: 20 },
    'A.left': { motorbike: 934, car: 120, truck: 8, bus: 0 },
    'B.right': { motorbike: 287, car: 84, truck: 1, bus: 0 },
    'B.through': { motorbike: 2395, car: 119, truck: 3, bus: 1 },
    'B.left': { motorbike: 999, car: 214, truck: 2, bus: 2 },
    'C.right': { motorbike: 813, car: 281, truck: 7, bus: 7 },
    'C.through': { motorbike: 3407, car: 2245, truck: 50, bus: 39 },
    'C.left': { motorbike: 185, car: 76, truck: 3, bus: 2 },
    'D.right': { motorbike: 523, car: 47, truck: 2, bus: 1 },
    'D.through': { motorbike: 993, car: 71, truck: 1, bus: 0 },
    'D.left': { motorbike: 1331, car: 322, truck: 9, bus: 6 },
  },
};
