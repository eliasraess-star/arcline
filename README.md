<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/arcline-light.svg" />
    <img src="public/brand/arcline-dark.svg" alt="Arcline" height="56" />
  </picture>
</h1>

**Chess openings as glowing paths on a wooden board.** Pick a move, watch it, see what comes next.

### [Open Arcline →](https://eliasraess-star.github.io/arcline/)

by **Elias Raess** · [LinkedIn](https://www.linkedin.com/in/elias-raess) · [GitHub](https://github.com/eliasraess-star)

[![The Arcline board with the most played continuations of an opening as glowing paths](public/og.jpg)](https://eliasraess-star.github.io/arcline/)

I wanted to see openings and understand them instead of memorising lists of moves. I am learning chess myself, on the way to 1300, and this is the tool I was missing. What's your favourite opening? [Let's connect.](https://www.linkedin.com/in/elias-raess)

## What it does

- **Paths.** The known continuations rise from the board: how often they are played, what they are called, and which one Stockfish prefers. The names of 3177 openings come from Lichess.
- **Ratings.** Every move is rated, from _Best move_ to _Blunder_, with the better one next to it.
- **Opponent.** Play on against theory and Stockfish, at three levels.
- **Search.** By name, ECO code or moves, typos included: `najdrof`, `B90`, `e4 c5`.
- **Your games.** Paste a PGN anywhere on the page. The curve shows where the game turned.
- **Share.** Every position has its own link, and a postcard with a picture of it.
- **[Opening Stories](https://eliasraess-star.github.io/arcline/stories/).** Where twelve great openings come from, who shaped them, and their famous games to play through on the board. Each page names its sources.
- **Your board.** 3D or 2D, in walnut, ash, forest or slate.
- **Works everywhere.** Without 3D graphics the flat board appears by itself. Offline, Arcline runs as an installed app, or as [one single file](https://eliasraess-star.github.io/arcline/arcline.html) that you can save and open with a double click.

And if you play the Queen's Gambit and then keep still for a moment, look up.

## How to read the paths

| On the board      | Means                                                                         |
| ----------------- | ----------------------------------------------------------------------------- |
| Red path          | the most played move in this position                                         |
| Other solid paths | also played; the stronger the path, the more often                            |
| Dotted path       | theory: the variation has a name but is hardly ever played                    |
| Brass star        | the first choice of Stockfish. It can be on any path, or on a move of its own |

The shares count rated games from the [open Lichess database](https://database.lichess.org/), blitz or slower, both players rated 1800 or higher. How they were counted is in [docs/data.md](docs/data.md).

## Keys

| Key                            |                                |
| ------------------------------ | ------------------------------ |
| Click, or `e` `2` and `e` `4`  | move a piece                   |
| <kbd>Enter</kbd>               | play the most played move      |
| <kbd>,</kbd> <kbd>.</kbd>      | back, forward                  |
| <kbd>←</kbd> <kbd>→</kbd>      | turn the board                 |
| <kbd>↑</kbd> <kbd>↓</kbd>      | tilt it, once it has the focus |
| <kbd>+</kbd> <kbd>-</kbd>      | zoom                           |
| <kbd>Ctrl</kbd> + <kbd>V</kbd> | paste a game                   |

## What you need

|                      | From version                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------- |
| Chrome, Edge         | 93                                                                                          |
| Firefox              | 98                                                                                          |
| Safari, iPhone, iPad | 15.4, and 16.4 for Stockfish, which needs [WebAssembly SIMD](https://caniuse.com/wasm-simd) |

WebGL draws the 3D board; without it the 2D board appears by itself. The first visit loads about half a megabyte. Stockfish follows only when a position has to be calculated.

## Privacy

There is no account, no tracking and no cookie. The page talks to no server but the one it comes from: a [content security policy](https://developer.mozilla.org/docs/Web/HTTP/CSP) in the page forbids every other connection. Your games never leave your device; the last position and your settings are kept in the browser's local storage. The page is hosted by GitHub Pages, which, like any web host, sees that its files are requested. My chess rating is fetched when the site is published, so your browser never contacts Chess.com.

## Known limits

- Only games from the normal starting position: no set-up positions, no Chess960 or other variants.
- The ratings are quick judgements of a small Stockfish. In sharp positions a thorough analysis may see it differently.
- The shares describe how strong amateurs play online. Grandmasters choose differently.
- Twelve openings have a story so far. The history was checked against the sources named on each page, but some old books were only available as quoted by others. Corrections are welcome.
- Tested automatically in Chromium, Firefox and WebKit on Linux, not on every phone.

## Development

You need [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/eliasraess-star/arcline.git
cd arcline
npm ci
npm run build    # writes dist/
npm start        # http://localhost:8080/arcline/
```

```bash
npm run lint     # ESLint and Prettier
npm test         # everything; the browser tests need: npx playwright install chromium
```

There is no framework and no server, only ES modules, plain CSS and [esbuild](https://esbuild.github.io/). [docs/architecture.md](docs/architecture.md) explains how the parts work together, [docs/decisions.md](docs/decisions.md) why they are the way they are.

```mermaid
flowchart LR
  data[("data/<br>names, shares, ratings")] --> chess
  stockfish["Stockfish<br>on demand"] <--> chess
  subgraph page ["The page"]
    chess["src/chess<br>openings, search, PGN"] --> app["src/app<br>state and wiring"]
    app <--> ui["src/ui<br>card, menus, postcard"]
    app <--> board["src/board<br>3D or 2D"]
  end
  subgraph magazine ["Opening Stories"]
    content[("content/stories")] --> pages["src/stories<br>written as HTML by the build"]
  end
  pages --> board
  worker["service worker<br>offline use"] -.- page
```

| Folder         |                                                                 |
| -------------- | --------------------------------------------------------------- |
| `src/app/`     | start, state of the game, keyboard and pointer, offline use     |
| `src/board/`   | the wooden board with three.js, and the 2D board                |
| `src/chess/`   | map of the openings, search, PGN and links, Stockfish           |
| `src/ui/`      | everything around the board                                     |
| `src/stories/` | the pages of the Opening Stories                                |
| `content/`     | the texts of the stories, with sources                          |
| `data/`        | names, frequencies and ratings, made by the scripts in `tools/` |
| `public/`      | copied as it is: icons, fonts, brand                            |
| `test/`        | unit tests and browser tests                                    |

**Publishing** happens by itself. Every change on `main` is linted, tested, built twice to prove that the same sources give the same bytes, and checked in three browser engines. If everything is green, exactly the files that were tested go to GitHub Pages. See [publish.yml](.github/workflows/publish.yml).

## Contributing

Found a mistake, or is your favourite opening missing? [Open an issue](https://github.com/eliasraess-star/arcline/issues/new/choose). [CONTRIBUTING.md](CONTRIBUTING.md) has the rest.

## Licence

[GPL-3.0-or-later](LICENSE), because Stockfish is part of the site. © 2026 Elias Raess. All other parts and their licences are in [THIRD-PARTY.md](THIRD-PARTY.md).

Arcline is not affiliated with Lichess, Chess.com or the Stockfish team.
