// LETTERFALL: game loop and state machine (title -> play -> pause -> gameover).
import {
  W, ROUND_SECONDS, START_LIVES, SPAWN_FIRST, SPAWN_FLOOR, SPAWN_SPEEDUP, SPEEDUP_EVERY,
  OPENING_LETTERS, MIN_WORD, MAX_WORD, SHUFFLE_COOLDOWN, SCORE_KEY, COLORS,
} from './config.js';
import { isWord } from './words.js';
import {
  createBoard, makeRng, spawnLetter, updateBoard, floodColumn, removeCells, hitTest,
  findByChar, shuffleBoard, colX,
} from './letters.js';
import { scoreValidWord, applyPenalty } from './scoring.js';import { createFx, burst, floatText, addShake, updateFx } from './particles.js';
import { sfx, toggleMute } from './audio.js';
import { createInput } from './input.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

function loadBest() {
  try {
    return Number(localStorage.getItem(SCORE_KEY)) || 0;
  } catch (err) {
    return 0;
  }
}

function saveBest(score) {
  try {
    localStorage.setItem(SCORE_KEY, String(score));
  } catch (err) {
    // Storage can be blocked; the best score then lasts only for this page visit.
  }
}

/** A fresh game object. `screen` is one of title | play | pause | over. */
function createGame(seed) {
  const rng = makeRng(seed);
  return {
    seed, rng, screen: 'title', clock: 0, frozen: false,
    board: createBoard(rng), fx: createFx(rng),
    score: 0, shownScore: 0, timeLeft: ROUND_SECONDS, elapsed: 0, lives: START_LIVES,
    chain: 0, prevWord: '', lastWord: '', lastPts: 0,
    tray: [], words: [], valid: 0, invalid: 0, bestWord: null, bestChain: 1,
    msg: null, trayShake: 0, spawnTimer: 0.4, quick: OPENING_LETTERS, shuffleCd: 0,
    best: loadBest(), over: null, overAge: 0, newBest: false,
    hover: { x: -1, y: -1 }, muted: false,
  };
}

let g = createGame(Date.now() & 0x7fffffff);

function startRound() {
  const best = g.best;
  const muted = g.muted;
  g = createGame(Date.now() & 0x7fffffff);
  g.best = best;
  g.muted = muted;
  g.screen = 'play';
  sfx.start();
}

function endRound(reason) {
  g.screen = 'over';
  g.over = { reason };
  g.overAge = 0;
  g.tray.forEach((cell) => { cell.sel = 0; });
  g.tray = [];
  g.newBest = g.score > g.best;
  if (g.newBest) {
    g.best = g.score;
    saveBest(g.score);
  }
  sfx.over();
}

function showMessage(text, color, life = 1.6) {
  g.msg = { text, color, age: 0, life };
}

/** Seconds until the next letter, shrinking every SPEEDUP_EVERY seconds of play. */
function spawnInterval() {
  if (g.quick > 0) {
    g.quick -= 1;
    return 0.22;
  }
  return Math.max(SPAWN_FLOOR, SPAWN_FIRST - SPAWN_SPEEDUP * Math.floor(g.elapsed / SPEEDUP_EVERY));
}

function dropLetter() {
  const result = spawnLetter(g.board, g.clock);
  if (!result || !result.flood) return;
  const gone = floodColumn(g.board, result.col, g.clock);
  const x = colX(result.col);
  for (const cell of gone) burst(g.fx, x, cell.y, COLORS.red, 5, 300);
  syncTray();
  addShake(g.fx, 0.9);
  sfx.flood();
  g.lives -= 1;
  showMessage('FLOOD! -1 HEART', COLORS.red);
  if (g.lives <= 0) endRound('FLOODED!');
}

/** Drops tray letters that were removed from the board and renumbers the rest. */
function syncTray() {
  g.tray = g.tray.filter((cell) => !cell.dead);
  g.tray.forEach((cell, i) => { cell.sel = i + 1; });
}

function update(dt) {
  g.clock += dt;
  if (g.frozen) return;
  updateFx(g.fx, dt);
  g.trayShake = Math.max(0, g.trayShake - dt);
  if (g.msg) {
    g.msg.age += dt;
    if (g.msg.age > g.msg.life) g.msg = null;
  }
  g.shownScore += (g.score - g.shownScore) * Math.min(1, dt * 9);
  if (Math.abs(g.score - g.shownScore) < 1) g.shownScore = g.score;
  if (g.screen === 'over') g.overAge += dt;
  if (g.screen !== 'play') return;

  g.elapsed += dt;
  g.timeLeft -= dt;
  g.shuffleCd = Math.max(0, g.shuffleCd - dt);
  if (g.timeLeft <= 0) {
    g.timeLeft = 0;
    endRound('TIME UP!');
    return;
  }
  g.spawnTimer -= dt;
  while (g.spawnTimer <= 0 && g.screen === 'play') {
    dropLetter();
    g.spawnTimer += spawnInterval();
  }
  for (const cell of updateBoard(g.board, dt)) {
    burst(g.fx, colX(cell.col), cell.y + 24, '#ffffff', 3, 110);
    sfx.land();
  }
}

/** Click a letter: add it to the tray, or take it back out if it is already there. */
function pick(cell) {
  if (cell.sel) {
    g.tray = g.tray.filter((c) => c !== cell);
    cell.sel = 0;
    g.tray.forEach((c, i) => { c.sel = i + 1; });
    sfx.click(1);
    return;
  }
  if (g.tray.length >= MAX_WORD) {
    g.trayShake = 0.2;
    return;
  }
  g.tray.push(cell);
  cell.sel = g.tray.length;
  sfx.click(g.tray.length);
}

function submit() {
  if (g.tray.length === 0) return;
  const word = g.tray.map((cell) => cell.ch).join('');
  if (word.length < MIN_WORD) {
    showMessage(`TOO SHORT: ${MIN_WORD}+ LETTERS`, COLORS.gold, 1.2);
    g.trayShake = 0.25;
    sfx.bad();
    return;
  }
  if (!isWord(word)) {
    g.invalid += 1;
    g.score = applyPenalty(g.score);
    g.chain = 0;
    g.prevWord = '';
    g.trayShake = 0.4;
    showMessage('NOT A WORD  -50', COLORS.red, 1.3);
    floatText(g.fx, '-50', W / 2, 260, COLORS.red, 34, 0.9);
    sfx.bad();
    return;
  }
  const usedGold = g.tray.some((cell) => cell.gold);
  const result = scoreValidWord(word, g.prevWord, g.chain, usedGold);
  g.score += result.points;
  g.chain = result.links;
  g.prevWord = word;
  g.lastWord = word;
  g.lastPts = result.points;
  g.valid += 1;
  g.words.push({ word, pts: result.points });
  if (!g.bestWord || result.points > g.bestWord.pts) g.bestWord = { word, pts: result.points };
  g.bestChain = Math.max(g.bestChain, result.multiplier);
  for (const cell of g.tray) burst(g.fx, colX(cell.col), cell.y, cell.gold ? COLORS.gold : COLORS.cyan, 9, 420);
  const points = result.points.toLocaleString('en-US');
  const parts = [];
  if (result.linked) parts.push(`CHAIN x${result.multiplier}!`);
  if (usedGold) parts.push('GOLD x2!');
  parts.push(`+${points}`);
  showMessage(parts.join(' '), result.linked ? COLORS.link : COLORS.gold, 1.7);
  floatText(g.fx, `+${points}`, W / 2, 270, COLORS.gold, 54, 1.2);
  removeCells(g.board, g.tray);
  g.tray = [];
  addShake(g.fx, 0.18);
  sfx.good(result.links);
}

function backspace() {
  const cell = g.tray.pop();
  if (cell) {
    cell.sel = 0;
    sfx.click(1);
  }
}

function shuffle() {
  if (g.shuffleCd > 0) return;
  shuffleBoard(g.board);
  g.shuffleCd = SHUFFLE_COOLDOWN;
  showMessage('SHUFFLED!', COLORS.cyan, 0.9);
  sfx.shuffle();
}

function setPause(on) {
  if (on && g.screen === 'play') g.screen = 'pause';
  else if (!on && g.screen === 'pause') g.screen = 'play';
}

/** Enter / click: begin from the title, leave pause, or restart after a round. */
function confirm() {
  if (g.screen === 'title') startRound();
  else if (g.screen === 'over' && g.overAge > 0.25) startRound();
  else if (g.screen === 'pause') setPause(false);
  else if (g.screen === 'play') submit();
}

const pointer = createInput(canvas, {
  click(x, y) {
    if (g.screen !== 'play') {
      if (g.screen === 'pause' || g.screen === 'title' || g.screen === 'over') confirm();
      return;
    }
    const cell = hitTest(g.board, x, y, g.clock);
    if (cell) pick(cell);
  },
  letter(ch) {
    if (g.screen === 'play') {
      const cell = findByChar(g.board, ch, g.clock);
      if (cell) pick(cell);
    } else if (ch === 'R' && g.screen === 'over') confirm();
    else if (ch === 'P') setPause(false);
    else if (ch === 'M') g.muted = toggleMute();
  },
  enter: confirm,
  back() {
    if (g.screen === 'play') backspace();
  },
  space() {
    if (g.screen === 'play') shuffle();
  },
  pause() {
    setPause(g.screen === 'play');
  },
  mute() {
    g.muted = toggleMute();
  },
  blur() {
    setPause(true);
  },
});

if (params.has('shot')) {
  stageShot(g, params.get('shot'), Number(params.get('seed')) || 7, Number(params.get('v')) || 1);
}

let last = performance.now();
function frame(now) {
  update(Math.min(0.05, (now - last) / 1000));
  last = now;
  g.hover = pointer;
  draw(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small hook so automated playtests can read the state.
window.__letterfall = { get state() { return g; } };
