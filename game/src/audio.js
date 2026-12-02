// Sound effects, all synthesised live with WebAudio (no audio files). Starts on the first input.
let ctx = null;
let master = null;
let muted = false;

function ready() {
  if (muted) return false;
  if (!ctx) {
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    } catch (err) {
      ctx = null;
      return false;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

/** One enveloped oscillator note. `slide` glides the pitch to freq * slide over the note. */
function tone(freq, dur, { type = 'sine', vol = 0.5, slide = 1, delay = 0 } = {}) {
  if (!ready()) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const note = (base, steps) => base * 2 ** (steps / 12);

export const sfx = {
  /** Picking the n-th letter: the pitch climbs a pentatonic-ish scale. */
  click(n) {
    tone(note(392, SCALE[Math.min(7, Math.max(0, n - 1))]), 0.09, { type: 'triangle', vol: 0.45 });
  },
  /** A valid word: a rising arpeggio that gets longer with the chain. */
  good(chain) {
    const steps = Math.min(6, 3 + chain);
    for (let i = 0; i < steps; i += 1) tone(note(523, SCALE[i]), 0.16, { type: 'square', vol: 0.18, delay: i * 0.06 });
    tone(note(523, SCALE[steps - 1]) * 2, 0.3, { type: 'sine', vol: 0.3, delay: steps * 0.06 });
  },
  bad() {
    tone(180, 0.22, { type: 'sawtooth', vol: 0.3, slide: 0.6 });
    tone(150, 0.25, { type: 'square', vol: 0.2, slide: 0.6, delay: 0.1 });
  },
  /** A column overflowed: a low thud and a falling siren. */
  flood() {
    tone(90, 0.5, { type: 'sawtooth', vol: 0.5, slide: 0.45 });
    tone(520, 0.45, { type: 'square', vol: 0.15, slide: 0.35, delay: 0.05 });
  },
  /** Round over: a slow descending line. */
  over() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.38, { type: 'triangle', vol: 0.4, delay: i * 0.22 }));
  },
  shuffle() {
    for (let i = 0; i < 5; i += 1) tone(300 + i * 90, 0.06, { type: 'square', vol: 0.12, delay: i * 0.035 });
  },
  land() {
    tone(150, 0.07, { type: 'sine', vol: 0.18, slide: 0.7 });
  },
  start() {
    [262, 330, 392, 523].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.35, delay: i * 0.07 }));
  },
};

/** Flips mute on or off; returns true when now muted. */
export function toggleMute() {
  muted = !muted;
  return muted;
}
