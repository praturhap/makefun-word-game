// LETTERFALL hand-in program (Node 22+, standard library only).
// It copies game/ and screenshots/ into the output directory and writes dossier.json,
// the summary the judge reads, using the vendored make.fun library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Limits the scorer enforces. Only text_max_bytes changes the bytes written; the rest
// make this program stop early, with a readable list, on an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(explainRefusal(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report ----

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

/** Lists the entries of a folder, or records that it could not be read. */
function listFolder(path: string, shown: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`${shown} cannot be read`);
    return [];
  }
}

/** Every problem found in the copied game/ folder: too many entries, too many bytes, long paths, bad index.html. */
function gameProblems(dir: string, c: DossierCaps, problems: string[]): void {
  const root = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  let indexBytes = -1;
  const longPaths: string[] = [];
  const pending = [''];
  while (pending.length > 0) {
    const rel = pending.pop()!;
    for (const item of listFolder(join(root, rel), `game/${rel}`, problems)) {
      const path = rel === '' ? item.name : `${rel}/${item.name}`;
      const info = lstatSync(join(root, path));
      entries += 1;
      if (Buffer.byteLength(path) > (c.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) longPaths.push(path);
      if (info.isDirectory()) pending.push(path);
      else if (info.isFile()) {
        bytes += info.size;
        if (path === 'index.html') indexBytes = info.size;
      } else problems.push(`game/${path} is a link or special file; only plain files and folders are allowed`);
    }
  }
  if (entries > (c.game_max_files ?? Infinity)) problems.push(`game/ holds ${formatNumber(entries)} files and folders (max ${formatNumber(c.game_max_files!)})`);
  if (bytes > (c.game_max_bytes ?? Infinity)) problems.push(`game/ files total ${formatNumber(bytes)} bytes (max ${formatNumber(c.game_max_bytes!)})`);
  for (const path of longPaths.slice(0, 5)) problems.push(`game/${path} has a path longer than the limit`);
  if (indexBytes < 0) problems.push('game/index.html is missing');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`game/index.html is ${formatNumber(indexBytes)} bytes (max ${formatNumber(INDEX_HTML_MAX_BYTES)})`);
}

/** Problems with screenshots/: count, name, size and whether each file really is a PNG or JPEG. */
function screenshotProblems(dir: string, c: DossierCaps, problems: string[]): void {
  const folder = join(dir, 'screenshots');
  const names = listFolder(folder, 'screenshots/', problems)
    .filter((item) => item.isFile() && !item.name.startsWith('.'))
    .map((item) => item.name)
    .sort();
  const maxCount = c.screenshots?.max ?? 4;
  const maxBytes = c.screenshots?.max_bytes ?? 262144;
  if (names.length === 0) problems.push('screenshots/ holds no image');
  if (names.length > maxCount) problems.push(`screenshots/ holds ${names.length} files (max ${maxCount})`);
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name} has a name the scorer will not accept`);
    const size = lstatSync(join(folder, name)).size;
    if (size > maxBytes) problems.push(`screenshots/${name} is ${formatNumber(size)} bytes (max ${formatNumber(maxBytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(join(folder, name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
}

/** The text printed when buildDossier refuses: every problem we can find, then the library's own message. */
function explainRefusal(dir: string, c: DossierCaps, err: Error): string {
  const problems: string[] = [];
  try {
    gameProblems(dir, c, problems);
    screenshotProblems(dir, c, problems);
  } catch {
    // A file vanished while we were looking; the library's message below still says why it refused.
  }
  if (problems.length === 0) return `main.ts: dossier.json was not written: ${err.message}`;
  return [
    `main.ts: dossier.json was not written; ${problems.length} problem(s):`,
    ...problems.map((line) => `  - ${line}`),
    `(the library stopped at: ${err.message})`,
  ].join('\n');
}
