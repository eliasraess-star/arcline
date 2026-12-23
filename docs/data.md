# Where the data comes from

Three files in `data/` make up the map of openings. All of them can be built again with the scripts in `tools/`.

## `atlas.json`: positions and names

Built from the [opening names of Lichess](https://github.com/lichess-org/chess-openings) (CC0), stored in `data/openings/`.

```bash
node tools/build-atlas.js
```

8059 positions are the way to all named openings. Positions reached by different orders of moves are one position, so a transposition finds its name.

## `popularity.json`: how often a move is played

Counted from one month of the [open Lichess database](https://database.lichess.org/) (CC0). The file itself says which month, which games and how many.

A game counts if

- it is a rated game of standard chess from the normal starting position,
- both players are rated 1800 or higher,
- it is blitz or slower: base time plus 40 times the increment is at least 180 seconds, or it is a correspondence game,
- no player is a bot.

The month is far too large to read as a whole, so the script takes equal numbers of games from 64 places spread over the file. It may be stopped earlier: the places come in an order that covers the whole month at any time. The numbers of the site come from 47 of them, 1.1 million games.

```bash
node tools/build-popularity.js count 2026-11 1500000 counts.json   # 45 minutes
node tools/build-popularity.js pack counts.json
```

How the numbers are used:

| Rule                                                               | Where                     |
| ------------------------------------------------------------------ | ------------------------- |
| Fewer than 30 games in a position: no percentages                  | `src/chess/popularity.js` |
| A named move played in less than 1 % of the games counts as theory | the dotted paths          |
| A move without a name is shown from 3 % on                         | also a solid path         |

**What this does not say.** The numbers describe strong amateurs who play online, mostly blitz. Grandmasters choose differently, and a move that is often played is not always good. That is why Stockfish's choice has a sign of its own.

## `evals.json`: Stockfish's verdicts

Stockfish 19 has rated all positions of the map in advance: to depth 15, and to depth 18 where the grade of a move was in doubt. Moves that are often played but leave the map are rated as well.

```bash
node tools/build-evals.js map   <engine> progress.jsonl
node tools/build-evals.js moves <engine> progress.jsonl
```

`<engine>` is a Stockfish binary, or `stockfish-19-single.js` from the npm package `stockfish`. Each position takes four characters: two for the score, two for the best move. The format is described in `src/chess/evaluations.js`.

A move is graded by how much of the winning chances it gives away, with the formula Lichess uses:

| Loss            | Grade      |
| --------------- | ---------- |
| Stockfish's own | best move  |
| under 5 points  | good       |
| from 5          | inaccuracy |
| from 10         | mistake    |
| from 15         | blunder    |

Moves that allow a mate, miss one, or give away much material in a decided game are graded more severely; see `src/chess/grading.js`.

## `public/journey.json`: my rating

The publishing workflow asks the [public Chess.com API](https://www.chess.com/news/view/published-data-api) twice a day (`tools/fetch-journey.js`) and publishes the answer as a file. Visitors never contact Chess.com. If Chess.com does not answer, the last known rating stays.
