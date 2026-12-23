# Architecture

Arcline is a static page: ES modules, plain CSS, no framework, no server. esbuild bundles it. This page explains which part does what and how they talk to each other. Why things are the way they are is in [decisions.md](decisions.md), where the data comes from in [data.md](data.md).

## The four parts

| Folder       | Knows                                       | Does not know             |
| ------------ | ------------------------------------------- | ------------------------- |
| `src/chess/` | openings, search, PGN, links, Stockfish     | the page. It runs in Node |
| `src/board/` | squares, pieces, paths, camera              | what an opening is        |
| `src/ui/`    | card, menus, dialogs, wording               | the rules of chess        |
| `src/app/`   | all of the above, and the state of the game |                           |

Only `src/app/` connects the others. `src/app/main.js` is the place to start reading: it creates every part and lists everything a person can do.

## From a click to a new picture

1. `pointer.js` or `keyboard.js` finds out which move is meant.
2. `game.js` plays it. It holds the only state of the game (`state.line`, `state.ply`, `state.game`) and makes sure that only one thing happens at a time.
3. `pieces.js` lets the piece glide. The move already counts; the picture follows, so nobody who is faster has to wait.
4. `view.js` asks `openings.describe()` for the name and the paths, adds the ratings, and hands the result to the card (`ui.render`) and to the board (`routes.show`).
5. `memory.js` stores the game and writes the link into the address bar. `notes.js` is the storage behind it, also where the browser blocks its own.

`view.js` has a second, smaller way: `refresh()` redraws only what depends on ratings, the opponent or a setting. Stockfish's answers arrive there.

## Two boards, one interface

`which-board.js` loads either `board3d.js` or `board2d.js`, each in a file of its own. The flat board comes when somebody prefers it, or when the browser has no WebGL. Both return the same object:

| Member            |                                                                               |
| ----------------- | ----------------------------------------------------------------------------- |
| `flat`            | `true` for the 2D board                                                       |
| `scene`           | size, camera, pointer, frames, `dress(design)`, `snapshot()` for the postcard |
| `pieces`          | where the pieces stand and how they move                                      |
| `hit(x, y)`       | `{piece, square, near}` under a point of the window                           |
| `where(square)`   | the other way round                                                           |
| `routes(options)` | the paths: `show`, `clear`, `hover`, `finish`                                 |
| `ceiling`         | the small surprise after the Queen's Gambit, `null` in 2D                     |
| `onLost`          | set by `main.js`: called when the graphics card gives up for good             |

Everything the two share lies directly in `src/board/`: movement (`pieces.js`), paths over time (`routes.js`), labels (`signs.js`, `seats.js`), gestures, the frame loop, the wood and the designs. `3d/` and `2d/` only draw.

What a path looks like is decided in one place, `meaning.js`. The key in the card and the words for screen readers say the same.

### Frames and quality

`loop.js` draws only when something has changed; a board nobody touches sways a little, and after half a minute it stands still and costs nothing. `3d/quality.js` measures how long frames take and moves between five levels of picture quality. It goes down at once, and up only while the board rests.

### Designs

`designs.js` lists the boards to choose from. A design is three woods (light, dark, frame) with a correction for the lamp of the 3D board and colours for the flat one. A new entry there appears in the settings by itself.

## Ratings and Stockfish

`engine.js` answers from `data/evals.json` for all positions of the map. Only other positions start Stockfish, in a worker that `stockfish.js` creates when it is needed, restarts once after a failure, and puts to sleep after three minutes without work.

`grading.js` compares the verdicts before and after a move, using the winning-chance formula of Lichess. `opponent.js` (in `src/chess/`) picks the moves of the two weaker levels.

## Text in, text out

`library.js` gathers search, pasted games, links and PGN. `parse(text)` returns `null` when the text is a search, otherwise `{line, ply, problem}`. A `problem` has a sentence for people; `line` holds as much of the game as could be read. Links are described in `links.js`; both of their forms have to stay readable for ever.

## Opening Stories

Each story is a file in `content/stories/`: text, people, variations, games, photographs and sources, no markup. `model.js` reads it and stops the build if a move is illegal or a source is missing. `tools/build-stories.js` writes one HTML page per story, a contents page and the sitemap, so everything can be read without JavaScript.

The games are played on the flat board from `src/board/board2d.js`. `viewers.js` creates a single one and moves it to the game somebody is looking at; until then a diagram stands there. The arrow keys move the pieces of the board on the screen.

The pictures of moves are drawn by the build: `shot()` in `line.js` works out the position and the way of the piece, `diagram.js` turns it into SVG. The first moves, the variations and the `moments` of every game get theirs without any extra work.

After adding a story or a photograph, run `node tools/build-story-pictures.js`. It makes the link previews and the light copies of the photographs.

## The page works offline

`tools/build-worker.js` writes a list of all files with their SHA-256 fingerprints into the service worker (`src/app/sw.js`). A file is stored only if its bytes match. The page itself is asked from the network first, so an update shows at the next visit, and files of an old version stay until no window uses them any more.

## Two editions

`npm run build` writes both from the same sources:

- `dist/index.html` with `dist/assets/`: small first load, everything large follows when needed.
- `dist/arcline.html`: one file with everything inside. It runs from a double click.

The constant `__WEB__` tells them apart, and only `src/app/platform.js` and the start in `main.js` look at it.

## Tests

| Command                       | Checks                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `npm run test:unit`           | rules, search, PGN, links, ratings, opponent, picture quality, labels          |
| `npm run test:e2e`            | the built site in Chromium: real clicks, taps and keys, 2D and 3D, offline use |
| `node test/run.js e2e clicks` | one part of it; the list is at the top of `test/e2e.js`                        |
| `node test/smoke.js firefox`  | the most important things in another browser, also `webkit`                    |

The browser tests reach into the page through `window.Arcline.app`.
