# Arcline

Chess openings as glowing paths on a wooden board. Pick a move, watch it, see what comes next.

![Arcline](og.png)

## Try it

Download [`index.html`](index.html) and double-click it. That is the whole program: one file, no installation, no account, no connection to any server.

## What it does

- **Paths.** Known continuations rise from the board, the most travelled one in red. The names of 3177 openings come from lichess.
- **Ratings.** Stockfish 19 runs in the page and rates every move, from _Best move_ to _Blunder_, and shows the better one.
- **Opponent.** Play on against theory and Stockfish, at three levels.
- **Search.** By name, ECO code or moves, typos included: `najdrof`, `B90`, `e4 c5`.
- **Your games.** Paste a PGN anywhere on the page. The curve shows where it turned.
- **Share.** Every position has its own link. The postcard makes a picture of it.
- **Offline.** Opened from the web, it can be installed as an app and works without a network.

| Key                            |                    |
| ------------------------------ | ------------------ |
| Click, or `e` `2` then `e` `4` | move a piece       |
| Enter                          | play the main line |
| `,` `.`                        | back, forward      |
| Arrows, `+` `-`                | turn, tilt, zoom   |
| Ctrl+V                         | paste a game       |

And if you play the Queen's Gambit and then keep still for a moment, look up.

## Privacy

Nothing leaves your device. A content security policy in the page forbids every connection to other servers. The last position is kept in the browser's local storage.

## Build and test

```bash
npm install
```

```bash
npm run build
```

```bash
npm test
```

`npm run build` joins `src/`, `data/` and `vendor/` into `index.html`. It needs only Node, `npm install` is for the tests (Playwright with Chromium). `npm start` serves the page on <http://localhost:8080>. Comments in the code are in German.

To publish it with GitHub Pages: _Settings → Pages → Deploy from a branch → `main`, `/ (root)`_.

## Licence

[GPL-3.0-or-later](LICENSE), because Stockfish is part of the page. All other parts and their licences are listed in [THIRD-PARTY.md](THIRD-PARTY.md).

Made by Elias Raess.
