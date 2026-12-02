// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// Sunset Apex GP: a top-down circuit racer, 6 cars, 3 laps, one memorable circuit.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Laps in a race, and cars on the grid (player + 5 rivals). */
export const LAPS = 3;
export const CAR_COUNT = 6;

/** Half the drivable width of the asphalt, in pixels. */
export const TRACK_HALF_WIDTH = 46;

/**
 * The circuit's control points, in order, closing back to the first. A long start
 * straight along the bottom, a fast right-hand sweeper, a tight chicane across the top,
 * a hairpin at the far left, and a downhill run back to the line.
 */
export const TRACK_POINTS = [
  [640, 602],
  [880, 602],
  [1040, 578],
  [1136, 492],
  [1148, 372],
  [1088, 268],
  [975, 232],
  [900, 280],
  [810, 242],
  [688, 186],
  [498, 178],
  [348, 196],
  [258, 276],
  [238, 392],
  [292, 492],
  [356, 566],
];

/** How finely the centreline is sampled (per control-point segment). */
export const TRACK_SAMPLES_PER_SEGMENT = 64;

export const PLAYER = {
  accel: 430,
  brake: 980,
  topSpeed: 588,
  reverseTop: 170,
  turnRate: 2.2,
  /** Pixels per second shown as 1 km/h on the speed readout. */
  kmhPerPxs: 0.46,
};

/** Rival skill: top speed and cornering as a fraction of the player's. */
export const RIVALS = [
  { name: 'VEX', color: '#e5484d', skill: 0.985 },
  { name: 'NOVA', color: '#f5c542', skill: 0.965 },
  { name: 'ORIN', color: '#46c26a', skill: 0.945 },
  { name: 'MIRA', color: '#9b6dd6', skill: 0.925 },
  { name: 'DASH', color: '#ef7d2e', skill: 0.905 },
];

export const PLAYER_CAR = { name: 'YOU', color: '#2fb7e8' };

/** Countdown lights: seconds each red light holds before GO. */
export const COUNTDOWN_STEP = 0.8;

export const PALETTE = {
  backdrop: '#10160f',
  grass: '#2a5c33',
  grassDark: '#234d2b',
  asphalt: '#34383f',
  asphaltEdge: '#e8e6df',
  curbRed: '#d8402f',
  curbWhite: '#f2efe6',
  sand: '#c9a86a',
  tree: '#1d4023',
  treeLight: '#2f6b3a',
  stand: '#4a3f55',
  crowd: '#e8b64c',
  panel: '#171c22',
  panelEdge: '#3a4350',
  text: '#f4f1e8',
  muted: '#a9b0a4',
  gold: '#f2c94c',
  speed: '#7fe0ff',
  danger: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-apex-gp.best-ms';
