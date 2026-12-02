// LETTERFALL tuning: arena geometry, round rules and physics numbers live here,
// so every other module reads names instead of magic numbers.

// Internal canvas size (the page scales it to the window).
export const W = 1280;
export const H = 720;

// Board: six columns of up to six letters, stacked from the floor upward.
export const COLS = 6;
export const STACK_MAX = 6;
export const COL_X0 = 280;
export const COL_W = 120;
export const CELL_W = 108;
export const CELL_H = 62;
export const FLOOR_Y = 690;
export const SPAWN_Y = 268;

// Round rules.
export const ROUND_SECONDS = 90;
export const START_LIVES = 3;
export const MIN_WORD = 3;
export const MAX_WORD = 7;
export const SHUFFLE_COOLDOWN = 10;
export const FLOOD_LOCK = 1.4;

// Spawn pacing: one letter every SPAWN_FIRST seconds, quicker every SPEEDUP_EVERY seconds.
export const SPAWN_FIRST = 1.6;
export const SPAWN_FLOOR = 0.75;
export const SPAWN_SPEEDUP = 0.14;
export const SPEEDUP_EVERY = 20;
export const OPENING_LETTERS = 7;
export const GOLD_CHANCE = 0.11;

// Scoring.
export const POINTS_PER_SQUARE = 10;
export const GOLD_MULTIPLIER = 2;
export const INVALID_PENALTY = 50;

// Physics of falling letters.
export const GRAVITY = 2000;
export const MAX_FALL_SPEED = 1100;
export const BOUNCE = 0.32;

export const SCORE_KEY = 'letterfall.best';

// Look: high-contrast gold and cyan on a dusk sky. System bold fonts only, no downloads.
export const FONT = '"Trebuchet MS", "Segoe UI", "DejaVu Sans", Verdana, Arial, sans-serif';
export const COLORS = {
  ink: '#0b0720',
  panel: 'rgba(12, 6, 34, 0.74)',
  edge: 'rgba(120, 230, 255, 0.45)',
  text: '#fff7e6',
  dim: 'rgba(255, 247, 230, 0.62)',
  gold: '#ffd23f',
  goldDeep: '#f59e0b',
  cyan: '#38e8ff',
  red: '#ff4d6d',
  link: '#ff5cc8',
  green: '#6dffb0',
};
