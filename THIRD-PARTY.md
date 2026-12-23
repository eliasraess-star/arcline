# Third-party software and data

What Arcline contains or was made with, and where the licence texts are. The single-file version, `arcline.html`, carries them inside.

## In the site

| Part                                                                                                                                                            | Version        | Licence       | Where                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------- | ------------------------------------------------------------ |
| [Stockfish](https://github.com/official-stockfish/Stockfish), as [Stockfish.js](https://github.com/nmrugg/stockfish.js) (lite, single-threaded)                 | 19.0.2         | GPL-3.0       | `vendor/stockfish/`, the unmodified npm build, `Copying.txt` |
| [three.js](https://github.com/mrdoob/three.js)                                                                                                                  | 0.128.0 (r128) | MIT           | npm package `three`                                          |
| [chess.js](https://github.com/jhlywa/chess.js)                                                                                                                  | 0.10.3         | BSD-2-Clause  | npm package `chess.js`                                       |
| [Newsreader](https://github.com/productiontype/Newsreader) and [Instrument Sans](https://github.com/Instrument/instrument-sans), reduced to the characters used | v26, v4        | OFL-1.1       | `public/fonts/`, licences in `vendor/fonts/`                 |
| [Opening names](https://github.com/lichess-org/chess-openings) of Lichess                                                                                       | 6a6f2315       | CC0-1.0       | `data/openings/`, `data/atlas.json`                          |
| Move frequencies, counted from the [Lichess game database](https://database.lichess.org/)                                                                       | see below      | CC0-1.0       | `data/popularity.json`                                       |
| Photographs of the Opening Stories                                                                                                                              |                | see each page | `public/stories/`; author, source and licence on every page  |

`data/evals.json` was calculated for this project with Stockfish 19. `data/popularity.json` was counted for this project; [docs/data.md](docs/data.md) says from which month and which games.

**Source code of Stockfish.** The engine is the unmodified build from the npm package [`stockfish@19.0.2`](https://www.npmjs.com/package/stockfish/v/19.0.2). Its complete source code is in the [Stockfish.js repository, tag v19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2).

## Only for building and testing

| Part                                                            | Version | Licence    | For                                         |
| --------------------------------------------------------------- | ------- | ---------- | ------------------------------------------- |
| [meshoptimizer](https://github.com/zeux/meshoptimizer)          | 1.3.0   | MIT        | thinned out the pieces, `src/board/slim.js` |
| [esbuild](https://esbuild.github.io/)                           | 0.28.2  | MIT        | puts the site together                      |
| [ESLint](https://eslint.org/), [Prettier](https://prettier.io/) | 10, 3   | MIT        | one style for the whole code                |
| [Playwright](https://playwright.dev/)                           | 1.63.0  | Apache-2.0 | browser tests                               |

This project is not affiliated with Lichess, Chess.com or the Stockfish team.
