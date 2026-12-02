// Deterministic staging for screenshots: ?shot=howto | play | end (with ?seed=N and ?v=2).
// Each scene is built with the game's own board, effects and renderer, then frozen so the
// frame is identical on every load. Nothing here runs unless the shot parameter is present.
import { COLS, COLORS } from './config.js';
import { makeRng, placeCell, rollLetter, colX, slotY } from './letters.js';
import { burst, floatText, updateFx } from './particles.js';

const SCENES = {
  1: {
    score: 1240, time: 47, links: 2, lives: 2, tray: 'CHAIN', prev: 'PINE', gold: [5, 2],
    counts: [5, 6, 4, 5, 6, 4], msg: 'CHAIN x3! +320', pts: 320, bestChain: 3,
    words: [['TIDE', 160], ['LAKE', 160], ['RAIN', 160], ['STORM', 250], ['GRAPE', 250], ['PINE', 320]],
    best: ['STORM', 250], valid: 9, invalid: 2,
  },
  2: {
    score: 3860, time: 12, links: 4, lives: 1, tray: 'GOLDEN', prev: 'ANGEL', gold: [0, 1],
    counts: [6, 5, 6, 4, 6, 5], msg: 'CHAIN x4! +1,000', pts: 1000, bestChain: 5,
    words: [['HOUSE', 250], ['SHORE', 500], ['LEARN', 750], ['TRAIN', 1000], ['ANGEL', 1000], ['QUIET', 250]],
    best: ['ANGEL', 1000], valid: 18, invalid: 3,
  },
};

/** Fills the board, selects the tray word, adds a gold letter, a falling letter and a burst of particles. */
function buildPlayScene(g, seed, variant) {
  const spec = SCENES[variant] || SCENES[1];
  const rng = makeRng(seed);
  g.board.rng = rng;
  g.fx.rng = rng;
  g.screen = 'play';
  g.frozen = true;
  g.clock = 12.3;

  spec.counts.forEach((count, col) => {
    for (let i = 0; i < count; i += 1) {
      const { ch } = rollLetter(g.board);
      placeCell(g.board, col, ch, false);
    }
  });

  // Tray letters: one per column, lit on the board and in the tray.
  [...spec.tray].forEach((ch, k) => {
    const col = k % COLS;
    const cells = g.board.cols[col].cells;
    const cell = cells[Math.min(cells.length - 1, (k % 3) + 1)];
    cell.ch = ch;
    cell.sel = k + 1;
    cell.gold = variant === 2 && ch === 'G';
    g.tray.push(cell);
  });
  const goldCol = g.board.cols[spec.gold[0]];
  const goldCell = goldCol.cells[Math.min(goldCol.cells.length - 1, spec.gold[1] + 2)];
  if (!goldCell.sel) goldCell.gold = true;

  // One letter still in the air, above the first column with room.
  const open = Math.max(0, g.board.cols.findIndex((c) => c.cells.length < 5));
  const { ch: fallingCh } = rollLetter(g.board);
  const falling = placeCell(g.board, open, fallingCh, false);
  falling.landed = false;
  falling.y = slotY(g.board.cols[open].cells.length - 1) - 80;
  falling.vy = 300;

  g.score = spec.score;
  g.shownScore = spec.score;
  g.timeLeft = spec.time;
  g.chain = spec.links;
  g.lives = spec.lives;
  g.prevWord = spec.prev;
  g.lastWord = spec.prev;
  g.lastPts = spec.pts;
  g.bestChain = spec.bestChain;
  g.words = spec.words.map(([word, pts]) => ({ word, pts }));
  g.bestWord = { word: spec.best[0], pts: spec.best[1] };
  g.valid = spec.valid;
  g.invalid = spec.invalid;
  g.elapsed = 90 - spec.time;
  g.shuffleCd = variant === 2 ? 0 : 6;
  g.spawnTimer = 1;
  g.quick = 0;
  g.msg = { text: spec.msg, color: COLORS.link, age: 0.36, life: 1.6 };

  burst(g.fx, colX(2), 430, COLORS.gold, 26, 420);
  burst(g.fx, colX(3), 470, COLORS.cyan, 18, 360);
  floatText(g.fx, `+${spec.pts.toLocaleString('en-US')}`, colX(1) + 30, 400, COLORS.gold, 46);
  updateFx(g.fx, 0.2);
}

/** Entry point used by main.js. `name` is howto, play or end; anything else leaves the game untouched. */
export function stageShot(g, name, seed, variant) {
  if (name === 'howto') {
    g.screen = 'title';
    g.frozen = true;
    g.clock = 6;
    g.best = 3860;
    return;
  }
  if (name !== 'play' && name !== 'end') return;
  buildPlayScene(g, seed, variant);
  if (name === 'play') return;

  // The end scene is the same busy board, but the round has just run out.
  for (const cell of g.tray) cell.sel = 0;
  g.tray = [];
  g.screen = 'over';
  g.over = { reason: 'TIME UP!' };
  g.overAge = 1;
  g.timeLeft = 0;
  g.score = 2480;
  g.shownScore = 2480;
  g.best = 2480;
  g.newBest = true;
  g.valid = 14;
  g.invalid = 3;
  g.bestWord = { word: 'GOLDEN', pts: 1440 };
  g.bestChain = 5;
  g.msg = null;
  g.fx.parts = [];
  g.fx.floats = [];
  g.words = ['LAKE', 'PINE', 'STORM', 'GRAPE', 'TRAIN', 'GOLDEN'].map((word, i) => ({ word, pts: 160 + i * 120 }));
}
