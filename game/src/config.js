// Emberwick tuning: one place for every number the other modules share.
export const VIEW = { width: 1280, height: 720 };
export const TILE = 46;                 // world pixels per maze tile
export const PLAYER_RADIUS = 0.30;      // in tiles
export const WALK_SPEED = 4.6;          // tiles per second
export const SPRINT_SPEED = 6.4;
export const WISP_SPEED = 2.55;
export const SIGHT_TILES = 4.6;         // full lantern radius at full oil
export const MIN_SIGHT_TILES = 2.4;     // radius when the oil is gone
export const OIL_DRAIN = 0.85;          // oil per second while walking
export const OIL_SPRINT_DRAIN = 2.2;
export const CHALK_PER_LEVEL = 6;
export const START_HEARTS = 3;

// The five depths. Mazes grow, loops thin out, and the dark gets company.
export const LEVELS = [
  { name: 'The Shallows',   cellsX: 11, cellsY: 8,  braid: 0.16, braziers: 3, flasks: 2, wisps: 1, par: 60 },
  { name: 'Moss Gallery',   cellsX: 14, cellsY: 10, braid: 0.13, braziers: 4, flasks: 2, wisps: 1, par: 85 },
  { name: 'The Flooded Hall', cellsX: 17, cellsY: 12, braid: 0.11, braziers: 5, flasks: 3, wisps: 2, par: 115 },
  { name: 'Cinder Vaults',  cellsX: 20, cellsY: 14, braid: 0.09, braziers: 6, flasks: 3, wisps: 2, par: 150 },
  { name: 'Heart of the Deep', cellsX: 24, cellsY: 16, braid: 0.07, braziers: 7, flasks: 4, wisps: 3, par: 200 },
];

export const SCORE = {
  brazier: 150,
  key: 100,
  flask: 25,
  chalkSaved: 15,
  levelClear: 500,
  parSecond: 10,
  wispPenaltySeconds: 5,
};

export const PALETTE = {
  ink: '#07090f',
  deepWater: '#0b1622',
  floorA: '#1e3242',
  floorB: '#192b39',
  floorEdge: '#101a24',
  wallTop: '#687d8f',
  wallTopLit: '#93a9bc',
  wallFace: '#3a4c5e',
  wallShadow: '#141e28',
  moss: '#3f7d5a',
  brass: '#e8b64c',
  ember: '#ffb347',
  flame: '#ff7a2f',
  dawn: '#ffe9a8',
  wisp: '#7fe7d2',
  parchment: '#f2e3c2',
  muted: '#9db2c4',
  danger: '#ff6b5e',
};
