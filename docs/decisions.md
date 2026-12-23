# Decisions

Choices that may look odd at first sight, and the reasons for them.

**No framework.** The page has one card, a few sheets and a board that draws itself. A framework would be larger than the interface it would manage.

**three.js r128, on purpose.** Newer versions changed how colours and light are calculated. The look of the board is tuned to this one, and the page needs nothing newer. It is loaded only by the 3D board.

**chess.js 0.10.3, on purpose.** Small, stable, and the generated data relies on its way of writing positions. `play-san.js` adds the one thing it is slow at. `test/hostile.test.js` feeds it broken input.

**Popularity and quality are two different signs.** Colour and width of a path say how often a move is played, the brass star says what Stockfish prefers. Mixing both into one score would hide what is interesting: popular moves that are not the best, and good moves hardly anybody plays.

**Vermilion means one thing.** Only the most played path and the logo have this colour.

**The flat board is not an emergency exit.** It has the same functions, and anybody can choose it. The browser tests play the same games on it.

**Changing between 2D and 3D reloads the page.** It takes a moment and keeps the game. In return no code has to take one board apart while the other one is being built.

**Stockfish comes late.** It is by far the largest file. Everything on the map is rated in advance, so most visitors never need it while browsing openings.

**The rating is fetched when the site is published.** Asking Chess.com from the page would hand every visitor's address to a third party, and the content security policy would need a hole.

**Looking at a game sends the opponent away.** A pasted game or a link shows exactly the moves it holds. An opponent would add one of its own.

**Links have two forms.** Short lines stay readable for people. Long ones are packed, with a length and a checksum, because messengers cut and change long addresses. What is broken is explained instead of silently showing another position.

**Sounds are calculated.** The knock of wood is two hundred lines of physics instead of a recording: smaller, free of licences, and never quite the same twice.

**The site is built once.** What the browsers have tested is byte for byte what gets published. A second build in the same run proves that the same sources give the same files.
