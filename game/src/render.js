// Everything that is drawn: dusk sky, the six columns, letter tiles, HUD, panels and overlays.
import {
  W, H, COLS, STACK_MAX, COL_X0, COL_W, CELL_W, CELL_H, FLOOR_Y, MAX_WORD,
  SHUFFLE_COOLDOWN, COLORS, FONT,
} from './config.js';
import { colX, hitTest } from './letters.js';
import { chainMultiplier, formatScore, formatTime, accuracyPercent } from './scoring.js';
import { drawFx, shakeOffset } from './particles.js';

const font = (px) => `bold ${px}px ${FONT}`;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draws one line of text (vertically centred on y). `outline` adds a dark stroke for readability. */
function label(ctx, str, x, y, px, color, align = 'left', outline = 0) {
  ctx.font = font(px);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = outline;
    ctx.strokeStyle = 'rgba(11, 7, 32, 0.92)';
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, border = COLORS.edge) {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = border;
  ctx.stroke();
}

function heart(ctx, x, y, s, filled) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.95);
  ctx.bezierCurveTo(x - s * 1.4, y + s * 0.1, x - s * 0.75, y - s * 0.95, x, y - s * 0.3);
  ctx.bezierCurveTo(x + s * 0.75, y - s * 0.95, x + s * 1.4, y + s * 0.1, x, y + s * 0.95);
  ctx.closePath();
  if (filled) {
    ctx.shadowColor = COLORS.red;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.red;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffd0da';
    ctx.stroke();
  } else {
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 247, 230, 0.35)';
    ctx.stroke();
  }
}

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// ---- background -------------------------------------------------------------------------------

function drawBackground(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#120a33');
  sky.addColorStop(0.35, '#3b1466');
  sky.addColorStop(0.62, '#a2307f');
  sky.addColorStop(0.84, '#ff7a45');
  sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#fff7e6';
  for (let i = 0; i < 46; i += 1) {
    const x = (i * 211 + 37) % W;
    const y = (i * 97 + 11) % 330;
    ctx.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.7 + i));
    ctx.fillRect(x, y, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
  }
  ctx.globalAlpha = 1;

  const glow = ctx.createRadialGradient(640, 560, 20, 640, 560, 330);
  glow.addColorStop(0, 'rgba(255, 226, 140, 0.85)');
  glow.addColorStop(0.35, 'rgba(255, 150, 80, 0.4)');
  glow.addColorStop(1, 'rgba(255, 120, 80, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 230, W, 490);
  ctx.beginPath();
  ctx.arc(640, 560, 130, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd36b';
  ctx.fill();

  for (let i = 0; i < 7; i += 1) {
    const speed = 6 + (i % 3) * 5;
    const x = ((i * 241 + t * speed) % (W + 360)) - 180;
    const y = 120 + (i * 83) % 420;
    ctx.fillStyle = `rgba(255, 190, 225, ${0.13 + (i % 3) * 0.05})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 90, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 50, y + 8, 60, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 55, y + 10, 70, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#1a0b33';
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 650 + Math.sin(x * 0.011) * 22 + Math.sin(x * 0.029) * 12);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

// ---- board ------------------------------------------------------------------------------------

function drawCell(ctx, cell, x, hovered, t) {
  const w = CELL_W - 6;
  const h = CELL_H - 8;
  const squash = cell.squash > 0 ? Math.sin((cell.squash / 0.18) * Math.PI) * 0.12 : 0;
  const lift = cell.sel ? -3 : hovered ? -2 : 0;
  ctx.save();
  ctx.translate(x, cell.y + lift);
  ctx.scale(1 + squash, 1 - squash);
  roundRect(ctx, -w / 2, -h / 2, w, h, 12);
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  let ink = '#e9fbff';
  let rim = 'rgba(56, 232, 255, 0.75)';
  if (cell.sel) {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#8cf3ff');
    ink = '#06324a';
    rim = '#ffffff';
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 26;
  } else if (cell.gold) {
    g.addColorStop(0, '#fff3a6');
    g.addColorStop(0.5, '#ffc933');
    g.addColorStop(1, '#e08a00');
    ink = '#4a2500';
    rim = '#fff3a6';
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 20;
  } else {
    g.addColorStop(0, hovered ? '#4458c8' : '#34459f');
    g.addColorStop(1, '#1b2266');
    if (hovered) rim = '#ffffff';
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = cell.sel || cell.gold ? 3 : 2;
  ctx.strokeStyle = rim;
  ctx.stroke();
  label(ctx, cell.ch, 0, 3, 40, ink, 'center');
  if (cell.gold) {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 5 + cell.id);
    sparkle(ctx, -w / 2 + 14, -h / 2 + 12, 8);
    ctx.globalAlpha = 0.55 + 0.45 * Math.cos(t * 4 + cell.id);
    sparkle(ctx, w / 2 - 12, h / 2 - 12, 6);
    ctx.globalAlpha = 1;
    label(ctx, 'x2', w / 2 - 14, -h / 2 + 12, 13, '#4a2500', 'center');
  }
  if (cell.sel) {
    ctx.beginPath();
    ctx.arc(-w / 2 + 11, -h / 2 + 11, 11, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ink;
    ctx.fill();
    label(ctx, String(cell.sel), -w / 2 + 11, -h / 2 + 12, 15, '#ffffff', 'center');
  }
  ctx.restore();
}

function drawBoard(ctx, g) {
  const hovered = g.screen === 'play' ? hitTest(g.board, g.hover.x, g.hover.y, g.clock) : null;
  for (let c = 0; c < COLS; c += 1) {
    const column = g.board.cols[c];
    const x = colX(c);
    const top = FLOOR_Y - STACK_MAX * CELL_H - 4;
    const locked = column.lockUntil > g.clock;
    const fullness = column.cells.length;
    roundRect(ctx, x - CELL_W / 2 - 4, top, CELL_W + 8, STACK_MAX * CELL_H + 8, 14);
    ctx.fillStyle = locked ? 'rgba(120, 10, 40, 0.7)' : 'rgba(10, 5, 32, 0.62)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(120, 230, 255, 0.3)';
    if (!locked && fullness >= STACK_MAX - 1) {
      const pulse = 0.55 + 0.45 * Math.sin(g.clock * 8);
      ctx.strokeStyle = `rgba(255, 77, 109, ${fullness >= STACK_MAX ? 0.6 + 0.4 * pulse : 0.35 + 0.3 * pulse})`;
      ctx.lineWidth = fullness >= STACK_MAX ? 4 : 3;
    }
    if (locked) {
      ctx.strokeStyle = COLORS.red;
      ctx.lineWidth = 4;
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let k = 1; k < STACK_MAX; k += 1) {
      ctx.beginPath();
      ctx.moveTo(x - CELL_W / 2, FLOOR_Y - k * CELL_H);
      ctx.lineTo(x + CELL_W / 2, FLOOR_Y - k * CELL_H);
      ctx.stroke();
    }
    for (const cell of column.cells) drawCell(ctx, cell, x, cell === hovered, g.clock);
    if (locked) label(ctx, 'FLOOD!', x, top + STACK_MAX * CELL_H * 0.5, 26, '#ffd0da', 'center', 6);
  }
}

// ---- HUD --------------------------------------------------------------------------------------

function drawTray(ctx, g) {
  const tile = 54;
  const gap = 6;
  const total = MAX_WORD * (tile + gap) - gap;
  const x0 = (W - total) / 2;
  const y = 112;
  const shake = g.trayShake > 0 ? Math.sin(g.trayShake * 70) * 10 * Math.min(1, g.trayShake / 0.3) : 0;
  panel(ctx, x0 - 12 + shake, y - 8, total + 24, tile + 16, g.trayShake > 0 ? COLORS.red : COLORS.edge);
  for (let i = 0; i < MAX_WORD; i += 1) {
    const x = x0 + i * (tile + gap) + shake;
    roundRect(ctx, x, y, tile, tile, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fill();
    const cell = g.tray[i];
    if (!cell) continue;
    const linked = g.prevWord && g.prevWord.includes(cell.ch);
    ctx.save();
    roundRect(ctx, x, y, tile, tile, 10);
    const grad = ctx.createLinearGradient(0, y, 0, y + tile);
    if (cell.gold) {
      grad.addColorStop(0, '#fff3a6');
      grad.addColorStop(1, '#ffb300');
    } else {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#8cf3ff');
    }
    ctx.shadowColor = linked ? COLORS.link : COLORS.cyan;
    ctx.shadowBlur = 22;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = linked ? 5 : 2;
    ctx.strokeStyle = linked ? COLORS.link : '#ffffff';
    ctx.stroke();
    ctx.restore();
    label(ctx, cell.ch, x + tile / 2, y + tile / 2 + 2, 38, '#06324a', 'center');
    if (linked) label(ctx, 'LINK', x + tile / 2, y + tile + 11, 11, COLORS.link, 'center', 4);
  }
  if (g.tray.length === 0) label(ctx, 'click letters to spell a word', W / 2, y + tile / 2, 20, COLORS.dim, 'center');
}

function drawChainBadge(ctx, g) {
  const mult = chainMultiplier(g.chain);
  const hot = g.chain > 0;
  panel(ctx, 206, 104, 200, 66, hot ? COLORS.link : COLORS.edge);
  label(ctx, 'CHAIN LINK', 306, 122, 15, COLORS.dim, 'center');
  label(ctx, `x${mult}`, 306, 150, 40, hot ? COLORS.link : COLORS.text, 'center', hot ? 5 : 0);
}

function drawLastWord(ctx, g) {
  panel(ctx, 874, 104, 200, 66);
  label(ctx, 'LAST WORD', 974, 120, 15, COLORS.dim, 'center');
  if (g.lastWord) {
    label(ctx, g.lastWord, 974, 142, 27, COLORS.gold, 'center');
    label(ctx, `+${formatScore(g.lastPts)}`, 974, 160, 14, COLORS.text, 'center');
  } else label(ctx, '---', 974, 146, 28, COLORS.dim, 'center');
}

function drawMessage(ctx, g) {
  const y = 214;
  if (g.msg) {
    const k = g.msg.age / g.msg.life;
    const pop = 1 + Math.max(0, 0.3 - g.msg.age) * 1.6;
    ctx.save();
    ctx.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1;
    ctx.translate(W / 2, y);
    ctx.scale(pop, pop);
    label(ctx, g.msg.text, 0, 0, 32, g.msg.color, 'center', 8);
    ctx.restore();
  } else if (g.screen === 'play') {
    const hint = g.prevWord ? `Share a letter with ${g.prevWord} to chain` : 'Build a word, then press ENTER';
    label(ctx, hint, W / 2, y, 20, COLORS.dim, 'center', 4);
  }
}

function drawSidePanels(ctx, g) {
  // Left: words found.
  panel(ctx, 20, 250, 240, 440);
  label(ctx, 'WORDS FOUND', 140, 276, 18, COLORS.cyan, 'center');
  label(ctx, String(g.valid), 140, 326, 58, COLORS.text, 'center', 6);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(40, 366, 200, 2);
  label(ctx, 'RECENT', 40, 388, 14, COLORS.dim);
  const recent = g.words.slice(-6).reverse();
  recent.forEach((entry, i) => {
    const y = 420 + i * 40;
    label(ctx, entry.word, 40, y, i === 0 ? 26 : 23, i === 0 ? COLORS.gold : COLORS.text);
    label(ctx, `+${formatScore(entry.pts)}`, 244, y + 1, 17, COLORS.dim, 'right');
  });
  if (recent.length === 0) label(ctx, 'no words yet', 140, 460, 20, COLORS.dim, 'center');

  // Right: round stats.
  panel(ctx, 1020, 250, 240, 440);
  label(ctx, 'BEST WORD', 1140, 276, 18, COLORS.cyan, 'center');
  label(ctx, g.bestWord ? g.bestWord.word : '---', 1140, 314, 34, COLORS.gold, 'center');
  if (g.bestWord) label(ctx, `+${formatScore(g.bestWord.pts)}`, 1140, 344, 17, COLORS.dim, 'center');
  label(ctx, 'BEST CHAIN', 1140, 392, 18, COLORS.cyan, 'center');
  label(ctx, `x${g.bestChain}`, 1140, 434, 46, g.bestChain > 1 ? COLORS.link : COLORS.text, 'center', 6);
  label(ctx, 'ACCURACY', 1140, 486, 18, COLORS.cyan, 'center');
  label(ctx, `${accuracyPercent(g.valid, g.invalid)}%`, 1140, 526, 40, COLORS.text, 'center', 6);
  const ready = g.shuffleCd <= 0;
  label(ctx, ready ? 'SPACE: SHUFFLE' : `SHUFFLE ${Math.ceil(g.shuffleCd)}s`, 1140, 584, 18, ready ? COLORS.green : COLORS.dim, 'center');
  roundRect(ctx, 1040, 602, 200, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  roundRect(ctx, 1040, 602, 200 * (1 - Math.max(0, g.shuffleCd) / SHUFFLE_COOLDOWN), 12, 6);
  ctx.fillStyle = ready ? COLORS.green : COLORS.goldDeep;
  ctx.fill();
  label(ctx, 'ENTER submit', 1140, 642, 16, COLORS.dim, 'center');
  label(ctx, 'BACKSPACE undo', 1140, 664, 16, COLORS.dim, 'center');
}

function drawHud(ctx, g) {
  // Timer, top left.
  const low = g.timeLeft <= 10 && g.screen === 'play';
  panel(ctx, 24, 18, 160, 76, low ? COLORS.red : COLORS.edge);
  label(ctx, 'TIME', 104, 34, 15, COLORS.dim, 'center');
  const pulse = low ? 1 + 0.06 * Math.sin(g.clock * 12) : 1;
  ctx.save();
  ctx.translate(104, 66);
  ctx.scale(pulse, pulse);
  label(ctx, formatTime(g.timeLeft), 0, 0, 44, low ? COLORS.red : COLORS.text, 'center', 6);
  ctx.restore();

  // Score, top centre.
  label(ctx, 'SCORE', W / 2, 24, 18, COLORS.cyan, 'center', 4);
  label(ctx, formatScore(g.shownScore), W / 2, 66, 64, COLORS.gold, 'center', 9);

  // Lives, top right.
  panel(ctx, 1096, 18, 160, 76);
  label(ctx, 'LIVES', 1176, 34, 15, COLORS.dim, 'center');
  for (let i = 0; i < 3; i += 1) heart(ctx, 1124 + i * 52, 66, 16, i < g.lives);

  drawChainBadge(ctx, g);
  drawTray(ctx, g);
  drawLastWord(ctx, g);
  drawMessage(ctx, g);
  drawSidePanels(ctx, g);
  if (g.muted) label(ctx, 'MUTED', 24, 112, 16, COLORS.dim);
}

// ---- screens ----------------------------------------------------------------------------------

/** Word-wraps `text` to `maxWidth` at the current font; returns the lines. */
function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const attempt = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(attempt).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = attempt;
  }
  if (line) lines.push(line);
  return lines;
}

function bigTile(ctx, ch, x, y, gold) {
  roundRect(ctx, x, y, 88, 98, 16);
  const grad = ctx.createLinearGradient(0, y, 0, y + 98);
  if (gold) {
    grad.addColorStop(0, '#fff3a6');
    grad.addColorStop(0.5, '#ffc933');
    grad.addColorStop(1, '#e08a00');
  } else {
    grad.addColorStop(0, '#4458c8');
    grad.addColorStop(1, '#1b2266');
  }
  ctx.shadowColor = gold ? COLORS.gold : COLORS.cyan;
  ctx.shadowBlur = 22;
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = gold ? '#fff3a6' : COLORS.cyan;
  ctx.stroke();
  label(ctx, ch, x + 44, y + 52, 70, gold ? '#4a2500' : '#e9fbff', 'center');
}

const RULES = [
  ['Click letters (or type them) to spell a word in the tray.', COLORS.cyan],
  ['Press ENTER to submit. Words need 3+ letters and must be real.', COLORS.cyan],
  ['CHAIN LINK: share a letter with your last word to build combo x2, x3, x4...', COLORS.link],
  ['GOLD letters double the points of any word that uses them.', COLORS.gold],
  ['If a column overflows it FLOODS and you lose a heart. 3 hearts, 90 seconds.', COLORS.red],
];

const KEYS = [
  ['MOUSE', 'Click a letter to pick it'],
  ['A - Z', 'Type letters to pick them'],
  ['ENTER', 'Submit the word'],
  ['BACKSPACE', 'Remove the last letter'],
  ['SPACE', 'Shuffle the board (10 s)'],
  ['ESC', 'Pause / resume'],
  ['TAB', 'Mute sound'],
];

/** Title screen, which doubles as the how-to-play page. */
function drawTitle(ctx, g) {
  const t = g.clock;
  [...'LETTERFALL'].forEach((ch, i) => {
    const s = t - i * 0.09;
    const drop = s < 0 ? -400 : s < 0.7 ? -Math.pow(1 - s / 0.7, 2) * 280 : Math.sin(t * 2 + i) * 2;
    bigTile(ctx, ch, 146 + i * 100, 16 + drop, i === 6);
  });
  label(ctx, 'Words that rain. Catch them before they flood.', W / 2, 150, 28, COLORS.text, 'center', 6);

  panel(ctx, 40, 182, 650, 400);
  label(ctx, 'HOW TO PLAY', 68, 210, 26, COLORS.cyan, 'left');
  let y = 244;
  RULES.forEach(([text, color], i) => {
    ctx.font = font(21);
    const lines = wrapLines(ctx, text, 556);
    ctx.beginPath();
    ctx.arc(76, y + 6, 16, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    label(ctx, String(i + 1), 76, y + 7, 20, COLORS.ink, 'center');
    lines.forEach((line, k) => label(ctx, line, 106, y + 6 + k * 26, 21, COLORS.text, 'left'));
    y += lines.length * 26 + 16;
  });

  panel(ctx, 710, 182, 530, 262);
  label(ctx, 'CONTROLS', 738, 210, 26, COLORS.cyan, 'left');
  KEYS.forEach(([key, what], i) => {
    const cy = 246 + i * 28;
    roundRect(ctx, 738, cy - 12, 128, 25, 8);
    ctx.fillStyle = 'rgba(56, 232, 255, 0.2)';
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    label(ctx, key, 802, cy + 1, 16, COLORS.cyan, 'center');
    label(ctx, what, 880, cy + 1, 19, COLORS.text, 'left');
  });

  panel(ctx, 710, 456, 530, 126, COLORS.link);
  label(ctx, 'THE TWIST: CHAIN LINK', 738, 482, 24, COLORS.link, 'left');
  ctx.font = font(19);
  wrapLines(ctx, 'A word that shares a letter with your last word raises the combo: x2, x3, x4... A miss resets it.', 480)
    .forEach((line, k) => label(ctx, line, 738, 514 + k * 24, 19, COLORS.text, 'left'));

  roundRect(ctx, 270, 594, 740, 58, 29);
  ctx.fillStyle = 'rgba(11, 7, 32, 0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.gold;
  ctx.stroke();
  ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 4);
  label(ctx, 'CLICK / PRESS ENTER TO START', W / 2, 624, 38, COLORS.gold, 'center');
  ctx.globalAlpha = 1;
  const bestText = g.best > 0 ? `BEST SCORE ${formatScore(g.best)}   |   ` : '';
  label(ctx, `${bestText}90 SECONDS   |   3 HEARTS`, W / 2, 682, 22, COLORS.cyan, 'center', 5);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6, 2, 20, 0.74)';
  ctx.fillRect(0, 0, W, H);
  label(ctx, 'PAUSED', W / 2, 270, 96, COLORS.gold, 'center', 10);
  label(ctx, 'Press ESC, ENTER or click to resume', W / 2, 360, 30, COLORS.text, 'center', 6);
  label(ctx, 'ENTER submit   |   BACKSPACE undo   |   SPACE shuffle   |   TAB mute', W / 2, 430, 22, COLORS.dim, 'center');
}

function statBox(ctx, x, y, caption, value, color, size = 42) {
  panel(ctx, x, y, 176, 112);
  label(ctx, caption, x + 88, y + 26, 16, COLORS.cyan, 'center');
  label(ctx, value, x + 88, y + 72, size, color, 'center', 4);
}

function drawOver(ctx, g) {
  ctx.fillStyle = 'rgba(6, 2, 20, 0.82)';
  ctx.fillRect(0, 0, W, H);
  const flooded = g.over && g.over.reason === 'FLOODED!';
  roundRect(ctx, 230, 28, 820, 664, 20);
  ctx.fillStyle = '#0e0830';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = flooded ? COLORS.red : COLORS.gold;
  ctx.stroke();
  label(ctx, g.over ? g.over.reason : 'TIME UP!', W / 2, 108, 92, flooded ? COLORS.red : COLORS.gold, 'center', 10);
  label(ctx, 'FINAL SCORE:', W / 2, 190, 34, COLORS.text, 'center', 6);
  label(ctx, formatScore(g.score), W / 2, 262, 118, COLORS.gold, 'center', 12);
  if (g.newBest) label(ctx, 'NEW BEST!', W / 2, 330, 28, COLORS.link, 'center', 6);
  else label(ctx, `BEST ${formatScore(g.best)}`, W / 2, 330, 24, COLORS.dim, 'center');
  const row = 376;
  statBox(ctx, 262, row, 'WORDS FOUND', String(g.valid), COLORS.text);
  statBox(ctx, 454, row, 'BEST WORD', g.bestWord ? g.bestWord.word : '---', COLORS.gold, 32);
  statBox(ctx, 646, row, 'BEST CHAIN', `x${g.bestChain}`, COLORS.link);
  statBox(ctx, 838, row, 'ACCURACY', `${accuracyPercent(g.valid, g.invalid)}%`, COLORS.text);
  const recent = g.words.slice(-6).map((entry) => entry.word).join('  .  ');
  label(ctx, recent ? `LAST WORDS: ${recent}` : 'No words this round', W / 2, 524, 22, COLORS.dim, 'center');
  ctx.globalAlpha = 0.78 + 0.22 * Math.sin(g.clock * 5);
  label(ctx, 'PRESS R TO RESTART', W / 2, 604, 50, COLORS.cyan, 'center', 9);
  ctx.globalAlpha = 1;
  label(ctx, 'or press ENTER / click', W / 2, 652, 20, COLORS.dim, 'center');
}

/** Draws the whole frame for the current screen. */
export function draw(ctx, g) {
  drawBackground(ctx, g.clock);
  if (g.screen === 'title') {
    drawTitle(ctx, g);
    return;
  }
  const shake = shakeOffset(g.fx);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawBoard(ctx, g);
  drawFx(g.fx, ctx);
  ctx.restore();
  drawHud(ctx, g);
  if (g.screen === 'pause') drawPause(ctx);
  else if (g.screen === 'over') drawOver(ctx, g);
}
