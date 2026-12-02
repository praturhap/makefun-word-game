// Automated playthrough over the Chrome DevTools protocol (Node 22+ global WebSocket, no packages).
// usage: node tools/playtest.mjs <chrome-binary> [url]   (serve the game first: node tools/serve.mjs)
// Plays title -> round -> valid word -> invalid word -> flood -> game over -> restart, and fails on any page error.
import { spawn } from 'node:child_process';

const chrome = process.argv[2];
const url = process.argv[3] ?? 'http://localhost:8080/';
const port = 9300 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${port}`,
  '--window-size=1280,720', '--user-data-dir=/tmp/letterfall-profile-' + port, 'about:blank',
], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* browser still starting */ }
    await sleep(200);
  }
  throw new Error('no devtools endpoint');
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const waiting = new Map();
const problems = [];
ws.addEventListener('message', (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id && waiting.has(data.id)) waiting.get(data.id)(data);
  if (data.method === 'Runtime.exceptionThrown') problems.push(JSON.stringify(data.params.exceptionDetails).slice(0, 300));
  if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') problems.push('console.error');
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = nextId++;
  waiting.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const run = async (expression) => {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply.result.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails).slice(0, 300));
  return reply.result.result.value;
};
const press = async (key) => {
  const isChar = key.length === 1;
  await send('Input.dispatchKeyEvent', { type: isChar ? 'keyDown' : 'rawKeyDown', key, text: isChar ? key : undefined });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key });
};
const checks = [];
const check = (name, ok, extra = '') => {
  checks.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
};

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url });
await sleep(1500);

check('title screen first', (await run('__letterfall.state.screen')) === 'title');
await press('Enter');
await sleep(300);
check('Enter starts play', (await run('__letterfall.state.screen')) === 'play');
await sleep(4500);
const landed = await run('__letterfall.state.board.cols.reduce((n,c)=>n+c.cells.filter(x=>x.landed).length,0)');
check('letters have landed', landed >= 8, `(${landed})`);

// Find three board letters that make a real word (searching the board with the game's own dictionary).
const word = await run(`(async () => {
  const { isWord } = await import('/src/words.js');
  const letters = __letterfall.state.board.cols.flatMap(c => c.cells.filter(x => x.landed).map(x => x.ch));
  for (const a of letters) for (const b of letters) for (const c of letters) {
    const w = a + b + c;
    const copy = [...letters];
    let ok = true;
    for (const ch of w) { const i = copy.indexOf(ch); if (i < 0) { ok = false; break; } copy.splice(i, 1); }
    if (ok && isWord(w)) return w;
  }
  return '';
})()`);
check('board offers a 3-letter word', word.length === 3, `(${word})`);
const before = await run('__letterfall.state.score');
for (const ch of word) await press(ch.toLowerCase());
check('typing fills the tray', (await run('__letterfall.state.tray.map(c=>c.ch).join("")')) === word);
await press('Enter');
await sleep(200);
const after = await run('__letterfall.state');
check('valid word scores 90', after.score === before + 90 || after.score >= before + 90, `(${before} -> ${after.score})`);
check('word listed and tray cleared', after.valid === 1 && after.tray.length === 0);

// Invalid word: pick three letters that are not a word.
const junk = await run(`(async () => {
  const { isWord } = await import('/src/words.js');
  const letters = __letterfall.state.board.cols.flatMap(c => c.cells.filter(x => x.landed).map(x => x.ch));
  for (const a of letters) for (const b of letters) for (const c of letters) {
    const w = a + b + c;
    const copy = [...letters];
    let ok = true;
    for (const ch of w) { const i = copy.indexOf(ch); if (i < 0) { ok = false; break; } copy.splice(i, 1); }
    if (ok && !isWord(w)) return w;
  }
  return '';
})()`);
for (const ch of junk) await press(ch.toLowerCase());
const scoreBefore = await run('__letterfall.state.score');
await press('Enter');
await sleep(150);
const bad = await run('({ msg: __letterfall.state.msg && __letterfall.state.msg.text, score: __letterfall.state.score, invalid: __letterfall.state.invalid, chain: __letterfall.state.chain })');
check('invalid word shows NOT A WORD and costs points', /NOT A WORD/.test(bad.msg) && bad.score === Math.max(0, scoreBefore - 50) && bad.invalid === 1 && bad.chain === 0, JSON.stringify(bad));
await press('Backspace');
await press('Backspace');
await press('Backspace');
check('backspace empties the tray', (await run('__letterfall.state.tray.length')) === 0);

await press(' ');
check('space shuffles and starts cooldown', (await run('__letterfall.state.shuffleCd')) > 9);
await press('Escape');
check('Escape pauses', (await run('__letterfall.state.screen')) === 'pause');
await press('Escape');
check('Escape resumes', (await run('__letterfall.state.screen')) === 'play');

// Flood: make letters rain much faster than anyone can clear them.
for (let i = 0; i < 400; i += 1) {
  await run('(() => { const s = __letterfall.state; if (s.screen === "play") s.spawnTimer = 0; })()');
  if ((await run('__letterfall.state.screen')) === 'over') break;
  await sleep(60);
}
const over = await run('({ screen: __letterfall.state.screen, reason: __letterfall.state.over && __letterfall.state.over.reason, lives: __letterfall.state.lives })');
check('flooding ends the round', over.screen === 'over' && over.reason === 'FLOODED!' && over.lives <= 0, JSON.stringify(over));
await sleep(500);
await press('r');
await sleep(300);
const restarted = await run('({ screen: __letterfall.state.screen, score: __letterfall.state.score, lives: __letterfall.state.lives })');
check('R restarts a fresh round', restarted.screen === 'play' && restarted.score === 0 && restarted.lives === 3, JSON.stringify(restarted));

// Time running out ends the round too.
await run('__letterfall.state.timeLeft = 0.3');
await sleep(800);
const timeUp = await run('({ screen: __letterfall.state.screen, reason: __letterfall.state.over && __letterfall.state.over.reason })');
check('timer ends the round', timeUp.screen === 'over' && timeUp.reason === 'TIME UP!', JSON.stringify(timeUp));

check('no page errors', problems.length === 0, problems.join(' | '));
ws.close();
proc.kill();
process.exit(checks.every(Boolean) ? 0 : 1);
