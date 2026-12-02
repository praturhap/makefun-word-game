// The board: six columns of letters. Spawning, gravity with a little bounce,
// gold letters, picking cells by mouse or key, flooding and shuffling.
import {
  COLS, STACK_MAX, COL_X0, COL_W, CELL_W, CELL_H, FLOOR_Y, SPAWN_Y,
  GRAVITY, MAX_FALL_SPEED, BOUNCE, GOLD_CHANCE, FLOOD_LOCK,
} from './config.js';
import { LETTER_WEIGHTS, VOWELS } from './words.js';

/** Small seeded random generator (mulberry32): the same seed always replays the same rain. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vertical centre of the n-th slot (0 = floor) of a column. */
export function slotY(n) {
  return FLOOR_Y - (n + 0.5) * CELL_H;
}

/** Horizontal centre of a column. */
export function colX(col) {
  return COL_X0 + col * COL_W + COL_W / 2;
}

export function createBoard(rng) {
  return {
    rng,
    cols: Array.from({ length: COLS }, () => ({ cells: [], lockUntil: 0 })),
    recent: [],
    nextId: 1,
  };
}

const LETTERS = Object.keys(LETTER_WEIGHTS);
const TOTAL_WEIGHT = LETTERS.reduce((sum, ch) => sum + LETTER_WEIGHTS[ch], 0);

function pickWeighted(rng, pool) {
  let total = 0;
  for (const ch of pool) total += LETTER_WEIGHTS[ch];
  let roll = rng() * total;
  for (const ch of pool) {
    roll -= LETTER_WEIGHTS[ch];
    if (roll <= 0) return ch;
  }
  return pool[pool.length - 1];
}

/**
 * Next letter to rain: English-weighted, but never three consonants or four vowels in a row,
 * so there is always something to build with. One in nine is gold.
 */
export function rollLetter(board) {
  const { rng, recent } = board;
  const lastThree = recent.slice(-3);
  const lastFour = recent.slice(-4);
  let pool = LETTERS;
  if (lastThree.length === 3 && lastThree.every((ch) => !VOWELS.includes(ch))) pool = [...VOWELS];
  else if (lastFour.length === 4 && lastFour.every((ch) => VOWELS.includes(ch))) pool = LETTERS.filter((ch) => !VOWELS.includes(ch));
  const ch = pickWeighted(rng, pool);
  recent.push(ch);
  if (recent.length > 8) recent.shift();
  return { ch, gold: rng() < GOLD_CHANCE };
}

function newCell(board, ch, gold, col, y, landed) {
  return { id: board.nextId++, ch, gold, col, sel: 0, y, vy: 0, landed, squash: 0, dead: false };
}

/**
 * Drops a letter into a random unlocked column. Returns { cell, col } when it falls,
 * { flood: true, col } when that column was already full, or null when every column is locked.
 */
export function spawnLetter(board, now) {
  const open = [];
  for (let i = 0; i < COLS; i += 1) if (board.cols[i].lockUntil <= now) open.push(i);
  if (open.length === 0) return null;
  const col = open[Math.floor(board.rng() * open.length)];
  const column = board.cols[col];
  const { ch, gold } = rollLetter(board);
  if (column.cells.length >= STACK_MAX) return { flood: true, col };
  const cell = newCell(board, ch, gold, col, SPAWN_Y, false);
  column.cells.push(cell);
  return { cell, col };
}

/** Gravity step. Returns the cells that touched down this frame (first landing only). */
export function updateBoard(board, dt) {
  const landings = [];
  for (const column of board.cols) {
    column.cells.forEach((cell, index) => {
      const target = slotY(index);
      cell.vy = Math.min(cell.vy + GRAVITY * dt, MAX_FALL_SPEED);
      cell.y += cell.vy * dt;
      if (cell.y >= target) {
        cell.y = target;
        if (cell.vy > 260) {
          cell.vy = -cell.vy * BOUNCE;
          cell.squash = 0.18;
          if (!cell.landed) landings.push(cell);
        } else cell.vy = 0;
        cell.landed = true;
      }
      if (cell.squash > 0) cell.squash = Math.max(0, cell.squash - dt);
    });
  }
  return landings;
}

/** Overflow: lock the column for a moment and clear its top half. Returns the cells that vanished. */
export function floodColumn(board, col, now) {
  const column = board.cols[col];
  const keep = Math.floor(column.cells.length / 2);
  const gone = column.cells.splice(keep);
  for (const cell of gone) cell.dead = true;
  column.lockUntil = now + FLOOD_LOCK;
  return gone;
}

/** Take cells (the submitted word) off the board; the ones above them fall. */
export function removeCells(board, cells) {
  const doomed = new Set(cells);
  for (const column of board.cols) column.cells = column.cells.filter((cell) => !doomed.has(cell));
  for (const cell of cells) cell.dead = true;
}

/** The landed cell under a point, or null. Cells in a locked column cannot be picked. */
export function hitTest(board, x, y, now) {
  for (let c = 0; c < COLS; c += 1) {
    const column = board.cols[c];
    if (column.lockUntil > now || Math.abs(x - colX(c)) > CELL_W / 2) continue;
    for (const cell of column.cells) {
      if (cell.landed && Math.abs(y - cell.y) <= CELL_H / 2 - 1) return cell;
    }
  }
  return null;
}

/** Cell for a typed letter: a landed, unselected one, preferring the top of the stacks. */
export function findByChar(board, ch, now) {
  let best = null;
  let bestRank = -1;
  for (let c = 0; c < COLS; c += 1) {
    const column = board.cols[c];
    if (column.lockUntil > now) continue;
    column.cells.forEach((cell, index) => {
      if (cell.ch === ch && cell.landed && !cell.sel && index > bestRank) {
        best = cell;
        bestRank = index;
      }
    });
  }
  return best;
}

/** Reshuffle every unselected letter among the unselected slots. Gold letters travel with their glow. */
export function shuffleBoard(board) {
  const loose = [];
  for (const column of board.cols) for (const cell of column.cells) if (!cell.sel && cell.landed) loose.push(cell);
  const faces = loose.map((cell) => ({ ch: cell.ch, gold: cell.gold }));
  for (let i = faces.length - 1; i > 0; i -= 1) {
    const j = Math.floor(board.rng() * (i + 1));
    [faces[i], faces[j]] = [faces[j], faces[i]];
  }
  loose.forEach((cell, i) => {
    cell.ch = faces[i].ch;
    cell.gold = faces[i].gold;
    cell.squash = 0.18;
  });
}

/** Put an already-landed letter on a column (used to stage screenshots). */
export function placeCell(board, col, ch, gold) {
  const column = board.cols[col];
  const cell = newCell(board, ch, gold, col, slotY(column.cells.length), true);
  column.cells.push(cell);
  return cell;
}

/** Total letters on the board. */
export function countCells(board) {
  return board.cols.reduce((sum, column) => sum + column.cells.length, 0);
}
