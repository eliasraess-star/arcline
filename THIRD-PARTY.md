# Third-party software and data

`index.html` contains the following, unless noted. The licence texts are in the folders named below.

| Part                                                                                                                                            | Version         | Licence      | Where                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------ | --------------------------------------------------------- |
| [Stockfish](https://github.com/official-stockfish/Stockfish), as [Stockfish.js](https://github.com/nmrugg/stockfish.js) (lite, single-threaded) | 19.0.2          | GPL-3.0      | `vendor/stockfish/` (unmodified npm build, `Copying.txt`) |
| [three.js](https://github.com/mrdoob/three.js)                                                                                                  | r128            | MIT          | `vendor/three/`                                           |
| [meshoptimizer](https://github.com/zeux/meshoptimizer), used beforehand to thin out the pieces, not part of the page                            | 1.3.0           | MIT          | `vendor/meshopt/`                                         |
| [chess.js](https://github.com/jhlywa/chess.js)                                                                                                  | 0.10.3          | BSD-2-Clause | `vendor/chess.js` (header)                                |
| [Newsreader](https://github.com/productiontype/Newsreader) and [Instrument Sans](https://github.com/Instrument/instrument-sans), subset         | v26, v4         | SIL OFL 1.1  | `vendor/fonts/`                                           |
| [lichess chess-openings](https://github.com/lichess-org/chess-openings), opening names                                                          | commit 6a6f2315 | CC0 1.0      | `data/openings/`, `data/atlas.json`                       |

`data/evals.json` was computed for this project with Stockfish 19.

**Source code of Stockfish.** The engine in `index.html` is the unmodified build from the npm package [`stockfish@19.0.2`](https://www.npmjs.com/package/stockfish/v/19.0.2). Its complete source code is in the [Stockfish.js repository, tag v19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2).

This project is not affiliated with lichess or with the Stockfish team.
