// Scoring rules: word value, CHAIN LINK combo and the gold-letter bonus.
import { POINTS_PER_SQUARE, GOLD_MULTIPLIER, INVALID_PENALTY } from './config.js';

/** True when the two words have at least one letter in common. */
export function sharesLetter(a, b) {
  if (!a || !b) return false;
  for (const ch of a) if (b.includes(ch)) return true;
  return false;
}

/** Number of chained words in a row -> the multiplier shown on screen (0 links = x1, 1 = x2, 2 = x3 ...). */
export function chainMultiplier(links) {
  return links > 0 ? links + 1 : 1;
}

/**
 * Value of a valid word. Base is length squared times ten; a word that shares a letter with the
 * previous valid word extends the chain; any gold letter doubles the result once more.
 */
export function scoreValidWord(word, previousWord, links, usedGold) {
  const linked = sharesLetter(word, previousWord);
  const nextLinks = linked ? links + 1 : 0;
  const multiplier = chainMultiplier(nextLinks);
  const goldFactor = usedGold ? GOLD_MULTIPLIER : 1;
  const base = word.length * word.length * POINTS_PER_SQUARE;
  return { base, multiplier, goldFactor, linked, links: nextLinks, points: base * multiplier * goldFactor };
}

/** A wrong word costs a little score but never goes below zero. */
export function applyPenalty(score) {
  return Math.max(0, score - INVALID_PENALTY);
}

/** Share of submitted words that were real, as a whole percent (100 before any attempt). */
export function accuracyPercent(valid, invalid) {
  const total = valid + invalid;
  return total === 0 ? 100 : Math.round((valid / total) * 100);
}

export function formatScore(n) {
  return Math.round(n).toLocaleString('en-US');
}

/** Seconds -> "1:23". */
export function formatTime(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
