/**
 * The one board of a page. Several boards can be on a story page, but only one of them is
 * alive: it moves to the plate that is being read, the others show a printed diagram.
 * Without WebGL the 2D board takes over, and without that the diagram itself keeps playing.
 */
import { Chess } from 'chess.js';

const PHONE = '(max-width: 760px)';
const IDLE = 20000; // ms without a plate in sight before the board is given up
const FULL_ROW = 8;

const painted = () =>
  new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(done));
    setTimeout(done, 500); // a tab in the background draws nothing
  });

const element = (name) => {
  const box = document.createElement('div');
  box.className = name;
  return box;
};

async function createBoard(options, flat) {
  if (!flat) {
    try {
      return (await import('../board/board3d.js')).createBoard(options);
    } catch (error) {
      options.container.replaceChildren();
      if (error.code !== 'webgl') console.warn(error);
    }
  }
  return (await import('../board/board2d.js')).createBoard(options);
}

export function createStage({ reduced }) {
  const box = element('stage');
  const container = element('stage__board');
  const signs = element('stage__signs');
  box.append(container, signs);
  const phone = matchMedia(PHONE);

  let board = null;
  let routes = null;
  let owner = null;
  let loading = null;
  let failed = false;
  let flat = false;
  let ways = [];
  let sound = null;
  let leaving = 0;

  const play = (way) => way && owner && owner.follow(way);

  /** A tap on either end of a path plays the move. */
  function tap(x, y) {
    if (!owner) return;
    owner.element.focus({ preventScroll: true });
    const hit = board.hit(x, y) || {};
    const at = [hit.piece, hit.square, hit.near].filter(Boolean);
    play(ways.find((way) => at.includes(way.from) || at.includes(way.to)));
  }

  async function load() {
    const made = await createBoard({ container, signs, reduced, mobile: phone.matches }, flat);
    board = made;
    board.onLost = () => {
      const last = owner;
      flat = true;
      close();
      if (last) stage.claim(last);
    };
    routes = board.routes({
      signs,
      reduced,
      maxSigns: 0,
      onPlay: (index) => play(ways[index]),
      onHover: () => {},
      obstacles: () => [],
    });
    board.scene.onTap = tap;
    board.scene.onHover = (x, y) => {
      const hit = x === null || x === undefined ? null : board.hit(x, y);
      const on = hit && ways.some((way) => [hit.piece, hit.square].includes(way.to));
      board.scene.setCursor(on ? 'pointer' : '');
    };
    board.scene.start();
  }

  /** Puts the owner's position on the board. */
  function place() {
    const { line, ply, turned } = owner.position();
    routes.clear();
    board.pieces.sync(line, ply, Chess);
    board.scene.touchShadows();
    board.scene.face(turned ? 'b' : 'w');
    makeRoom(owner.game());
  }

  /** Space beside the board for one or two rows of captured pieces. */
  function makeRoom(game) {
    const lost = { w: 0, b: 0 };
    for (const move of game.history({ verbose: true })) if (move.captured) lost[move.color]++;
    const most = Math.max(lost.w, lost.b);
    board.scene.setRoom(most > FULL_ROW ? 1.75 : most ? 1.05 : 0);
  }

  function close() {
    clearTimeout(leaving);
    leaving = 0;
    const last = owner;
    owner = null;
    box.classList.remove('is-shown');
    box.remove();
    if (board) {
      board.dispose();
      container.replaceChildren();
      signs.replaceChildren();
      board = routes = null;
    }
    if (last) last.left();
  }

  // The page scrolls on over the board: the wheel never reaches it
  box.addEventListener('wheel', (event) => event.stopPropagation(), {
    capture: true,
    passive: true,
  });
  new ResizeObserver(() => board && owner && board.scene.resize()).observe(container);

  const stage = {
    /** True while this viewer has the board and its pieces can move. */
    has: (viewer) => owner === viewer && !!board && !loading,
    owner: () => owner,

    /** Brings the board to a viewer. */
    async claim(viewer) {
      if (failed || owner === viewer) return;
      const last = owner;
      owner = viewer;
      box.classList.remove('is-shown');
      if (last) {
        last.pause();
        last.left();
      }
      viewer.plate.append(box);
      if (!board) {
        viewer.plate.classList.add('is-waiting');
        loading ??= load().finally(() => {
          loading = null;
        });
        try {
          await loading;
        } catch (error) {
          console.warn(error);
          failed = true;
        }
        viewer.plate.classList.remove('is-waiting');
        if (failed) return void close();
      }
      if (owner !== viewer || !board) return;
      board.scene.resize();
      place();
      await painted();
      if (owner !== viewer) return;
      box.classList.add('is-shown');
      viewer.arrived();
    },

    /** No board in sight: after a while its memory is given back. */
    rest(quiet) {
      if (quiet && !leaving && board) leaving = setTimeout(close, IDLE);
      if (!quiet && leaving) {
        clearTimeout(leaving);
        leaving = 0;
      }
    },

    place,

    move(move, game, back) {
      makeRoom(game);
      const check = back || !game.in_check() ? '' : game.in_checkmate() ? 'mate' : 'check';
      const onLand = () => sound && sound.move(move, check, back);
      board.scene.poke();
      return back ? board.pieces.unmove(move, { onLand }) : board.pieces.move(move, { onLand });
    },

    /** Shows where the game can go from here. The first one is the path of this game. */
    show(list, movers) {
      ways = list;
      routes.setMaxSigns(list.length > 1 ? 4 : 0);
      routes.show(list, movers);
      // The labels speak of how often a move is played. Here they stand for the lines of the story
      signs.querySelectorAll('.sign').forEach((sign, i) => {
        const way = list[i];
        if (way) sign.setAttribute('aria-label', `Play ${way.san}, ${way.label}`);
      });
    },
    clear() {
      ways = [];
      routes.clear();
    },

    turn(turned) {
      board.scene.face(turned ? 'b' : 'w');
    },

    /** Off until somebody asks for it. Resolves to the new state. */
    async sound() {
      sound = sound ? null : (await import('../app/sound.js')).Sound.create();
      return !!sound;
    },
  };
  return stage;
}
