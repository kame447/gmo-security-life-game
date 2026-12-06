/** Outdoor addresses are shared by façades, portals and the walking network. */
export const NEIGHBOR_PLAN = {
  width: 104,
  height: 80,
  rail: { y: 46, rows: 2 },
  avenues: [30, 64],
  streets: [35, 74],
  crossingColumns: [33, 34, 35, 36, 37, 38, 39, 72, 73, 74, 75, 76, 77, 78],
  schoolGround: { x: 5, y: 16, w: 26, h: 10 },
  schoolGym: { x: 25, y: 5, w: 7, h: 8 },
  universityCourt: { x: 43, y: 13, w: 24, h: 14 },
  stationSquare: { x: 40, y: 54, w: 32, h: 10 },
  commuteMeetings: {
    academic: { x: 34, y: 42 },
    technical: { x: 73, y: 42 },
    applied: { x: 42, y: 56 },
  },
  river: [
    { x: 86, y: 0, w: 4, h: 26 },
    { x: 88, y: 26, w: 4, h: 25 },
    { x: 86, y: 51, w: 4, h: 29 },
  ],
  landmarks: {
    schoolGate: { x: 16, y: 27 },
    universityGate: { x: 54, y: 28 },
    westCrossing: { x: 34, y: 47 },
    eastCrossing: { x: 73, y: 47 },
    riverBridge: { x: 89, y: 29 },
    riverWater: { x: 87, y: 20 },
    riverPark: { x: 94, y: 22 },
    southRiverPark: { x: 94, y: 73 },
    busStop: { x: 57, y: 57 },
    board: { x: 43, y: 56 },
  },
} as const;

export const NEIGHBOR_PLACES = {
  highSchool: { building: { x: 5, y: 4, w: 18, h: 8 }, door: { x: 13, y: 11, w: 2 }, front: { x: 13, y: 12 } },
  university: { building: { x: 43, y: 4, w: 24, h: 9 }, door: { x: 54, y: 12, w: 2 }, front: { x: 54, y: 13 } },
  office: { building: { x: 61, y: 51, w: 10, h: 10 }, door: { x: 66, y: 60, w: 2 }, front: { x: 66, y: 61 } },
  station: { building: { x: 44, y: 48, w: 16, h: 6 }, door: { x: 52, y: 53 }, front: { x: 52, y: 54 } },
  home: { building: { x: 19, y: 35, w: 10, h: 7 }, door: { x: 24, y: 41 }, front: { x: 24, y: 42 } },
  cafe: { building: { x: 42, y: 35, w: 9, h: 8 }, door: { x: 46, y: 42 }, front: { x: 46, y: 43 } },
  bookstore: { building: { x: 55, y: 35, w: 12, h: 8 }, door: { x: 61, y: 42 }, front: { x: 61, y: 43 } },
  konbini: { building: { x: 23, y: 53, w: 10, h: 7 }, door: { x: 28, y: 59 }, front: { x: 28, y: 60 } },
  // A separate frontage for the evening venue being developed in parallel.
  izakaya: { building: { x: 54, y: 70, w: 10, h: 7 }, door: { x: 59, y: 76 }, front: { x: 59, y: 77 } },
} as const;

/** Individually placed homes: campus flats, railway streets and narrow river lots. */
export const NEIGHBOR_RESIDENTIAL_PLOTS = [
  { id: 'neighbor-house', kind: 'house', x: 96, y: 3, w: 7, h: 6, style: 'house-river-patio', streetY: 10 },
  { id: 'neighbor-campus-court', kind: 'apartment', x: 79, y: 3, w: 6, h: 8, style: 'apartment-campus-court', streetY: 12 },
  { id: 'neighbor-maple-walkup', kind: 'apartment', x: 79, y: 16, w: 6, h: 9, style: 'apartment-maple-walkup', streetY: 26 },
  { id: 'neighbor-corner-gable', kind: 'house', x: 96, y: 17, w: 7, h: 7, style: 'house-corner-gable', streetY: 26 },
  { id: 'neighbor-laneway-studio', kind: 'house', x: 5, y: 35, w: 9, h: 7, style: 'house-laneway-studio', streetY: 43 },
  { id: 'neighbor-campus-lofts', kind: 'apartment', x: 5, y: 52, w: 7, h: 8, style: 'apartment-campus-lofts', streetY: 62 },
  { id: 'neighbor-pale-tile', kind: 'house', x: 14, y: 52, w: 7, h: 6, style: 'house-pale-tile', streetY: 62 },
  { id: 'neighbor-station-brick', kind: 'apartment', x: 5, y: 70, w: 9, h: 7, style: 'apartment-station-brick', streetY: 78 },
  { id: 'neighbor-urban-stairs', kind: 'apartment', x: 19, y: 70, w: 10, h: 7, style: 'apartment-urban-stairs', streetY: 78 },
  { id: 'neighbor-river-balcony', kind: 'apartment', x: 79, y: 35, w: 6, h: 8, style: 'apartment-river-balcony', streetY: 43 },
  { id: 'neighbor-canal-veranda', kind: 'house', x: 96, y: 35, w: 7, h: 7, style: 'house-canal-veranda', streetY: 43 },
  { id: 'neighbor-glass-corner', kind: 'apartment', x: 79, y: 53, w: 6, h: 8, style: 'apartment-glass-corner', streetY: 62 },
  { id: 'neighbor-canal-gallery', kind: 'apartment', x: 96, y: 53, w: 7, h: 8, style: 'apartment-canal-gallery', streetY: 62 },
  { id: 'neighbor-urban-cube', kind: 'house', x: 96, y: 70, w: 7, h: 7, style: 'house-urban-cube', streetY: 78 },
  { id: 'neighbor-south-court', kind: 'apartment', x: 42, y: 70, w: 10, h: 7, style: 'apartment-south-court', streetY: 78 },
  { id: 'neighbor-white-terrace', kind: 'apartment', x: 66, y: 70, w: 6, h: 7, style: 'apartment-white-terrace', streetY: 78 },
] as const;
