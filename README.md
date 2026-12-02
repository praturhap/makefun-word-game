# LETTERFALL — Words That Rain

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/praturhap/makefun-word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/praturhap/makefun-word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

![LETTERFALL mid-round](screenshots/1-cover.jpg)

**Words that rain. Catch them before they flood.**

LETTERFALL is a one-screen word game for the desktop browser. Letters fall from a dusk sky into
six columns. You click (or type) letters to spell words from what you can see, press ENTER, and
clear them away before a column overflows. It is plain HTML, canvas and ES modules: no build step,
no network, no downloaded fonts or images. Every picture is drawn by code and every sound is
synthesised with WebAudio.

## The twist: CHAIN LINK

Each word you submit has to share **at least one letter with the previous word** to keep the
combo alive. The first link is worth **x2**, the next **x3**, then **x4** and so on. A word that
does not link, or a word that is not a word, resets the chain. The tray shows a pink LINK tag on
the letters that connect to your last word, so you can plan the next link before you press ENTER.

A random **gold letter** shows up now and then: any word that uses one scores double again.

## How to play

| Input | Action |
| --- | --- |
| Mouse click, or type A-Z | Pick a letter (click or type it again to unpick) |
| ENTER | Submit the word (3+ letters, must be a real word) |
| BACKSPACE | Remove the last letter from the tray |
| SPACE | Shuffle the board (10 second cooldown) |
| ESC | Pause / resume |
| TAB | Mute / unmute |
| R or ENTER | Restart after a round |

- A valid word scores **length² × 10**, multiplied by the chain combo and by x2 with a gold letter.
- A word that is not in the dictionary costs 50 points and breaks the chain, but never a heart.
- If a letter lands on a full column (6 letters) it **floods**: you lose a heart, the column locks
  for a moment and its top half is cleared.
- A round lasts 90 seconds. You also lose when all 3 hearts are gone. Letters fall faster every 20 seconds.
- The end screen shows your final score, words found, best word, best chain and accuracy.

## Run it

Any static file server works. The repo includes a tiny one:

```sh
node tools/serve.mjs 8080
# open http://localhost:8080/ in desktop Chrome
```

Screenshot staging (same renderer, frozen deterministic scenes): `?shot=howto`,
`?shot=play&seed=7`, `?shot=play&seed=21&v=2`, `?shot=end`.

## Source map

| File | Job |
| --- | --- |
| `game/index.html` | page shell and the canvas |
| `game/src/main.js` | game loop and state machine (title, play, pause, game over) |
| `game/src/config.js` | arena size, colours and every tuning number |
| `game/src/words.js` | built-in dictionary, `isWord`, English letter frequencies |
| `game/src/letters.js` | spawning, gravity and bounce, gold letters, flood, shuffle |
| `game/src/scoring.js` | word value, chain link combo, gold bonus |
| `game/src/input.js` | mouse and keyboard |
| `game/src/audio.js` | WebAudio sound effects |
| `game/src/particles.js` | particles, floating text, screen shake |
| `game/src/render.js` | sky, board, HUD, title / how-to, pause and game-over screens |
| `game/src/shots.js` | deterministic screenshot scenes |
| `main.ts` | hand-in program: copies the game and screenshots and writes `dossier.json` |
| `tools/serve.mjs` | local static server |

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/game/`, `out/screenshots/` and `out/dossier.json`. The output is deterministic:
running it twice gives byte-identical files. `out/` is git-ignored.

## Notes on the rules

- Letters are drawn from English frequencies, but the generator never deals three consonants or
  four vowels in a row, so a word is always possible.
- Letter keys always pick letters while a round runs, so pause and mute use ESC and TAB.
- Best score is kept in `localStorage` when the browser allows it. No cookies, no network calls.

## License

MIT, see [LICENSE](./LICENSE).
