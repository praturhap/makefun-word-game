// Keyboard and mouse. Turns raw events into the small set of actions the game understands.
import { W, H } from './config.js';

/**
 * handlers: click(x, y), letter(ch), enter(), back(), space(), pause(), mute().
 * Coordinates are in canvas space (1280 x 720) whatever size the page draws it at.
 */
export function createInput(canvas, handlers) {
  const pointer = { x: -1, y: -1 };

  function toCanvas(event) {
    const box = canvas.getBoundingClientRect();
    return { x: ((event.clientX - box.left) * W) / box.width, y: ((event.clientY - box.top) * H) / box.height };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toCanvas(event);
    pointer.x = p.x;
    pointer.y = p.y;
    handlers.click(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.x = -1;
    pointer.y = -1;
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'Enter') handlers.enter();
    else if (key === 'Backspace') handlers.back();
    else if (key === ' ') handlers.space();
    else if (key === 'Escape') handlers.pause();
    else if (key === 'Tab') handlers.mute();
    else if (/^[a-zA-Z]$/.test(key) && !event.repeat) handlers.letter(key.toUpperCase());
    else return;
    event.preventDefault();
  });

  // Losing focus pauses a round in progress; the context menu would swallow clicks on letters.
  window.addEventListener('blur', () => handlers.blur && handlers.blur());
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return pointer;
}
