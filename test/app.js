/** What the browser tests do with the page: play, click, look. */
import assert from 'node:assert/strict';

const PIECES = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

export const moves = (text) => text.split(' ');

export function createApp(page) {
  const evaluate = (task, value) => page.evaluate(task, value);
  const app = {
    page,
    evaluate,
    ready: () => evaluate(() => Arcline.app.ready),
    state: () =>
      evaluate(() => {
        const { state } = Arcline.app;
        const { ply, line, foe, busy, thinking } = state;
        return { ply, line, foe, busy, thinking, fen: state.game.fen() };
      }),
    load: (line, ply) => evaluate(([l, p]) => Arcline.app.load(l, p), [line, ply]),
    play: (san) => evaluate((move) => Arcline.app.play(move), san),
    /** Waits until no sequence of moves is running. */
    async free() {
      await page.waitForTimeout(100);
      await page.waitForFunction(() => !Arcline.app.state.busy);
    },
    /** What the card says. */
    card: () =>
      evaluate(() => {
        const text = (selector) =>
          (document.querySelector(selector)?.textContent || '').replace(/\u00a0/g, ' ');
        const routes = document.querySelectorAll('.card__routes li:not([hidden]) .route__san');
        return {
          eco: text('.card__eco'),
          name: text('.card__name'),
          note: text('.card__note'),
          moves: text('.card__moves'),
          routes: [...routes].map((route) => route.textContent),
        };
      }),
    /** Every piece stands where the rules say, and nowhere else. */
    async boardIsRight() {
      const wrong = await evaluate(() => {
        const { P, state } = Arcline.app;
        const squares = [...'abcdefgh'].flatMap((file) => [...'12345678'].map((r) => file + r));
        return squares.filter((square) => !!state.game.get(square) !== !!P.at(square));
      });
      assert.deepEqual(wrong, []);
    },
    /** A real click, or a real tap, on a square. */
    async click(square, { touch = false } = {}) {
      const { x, y } = await evaluate((name) => Arcline.app.board.where(name), square);
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    },
    /** Plays 'e2e4' with two clicks and waits for the move to count. */
    async clickMove(move, options) {
      const { ply } = await app.state();
      await app.click(move.slice(0, 2), options);
      await app.click(move.slice(2, 4), options);
      if (move[4]) await page.click(`.promotion [aria-label="${PIECES[move[4]]}"]`);
      try {
        await page.waitForFunction((n) => Arcline.app.state.ply === n, ply + 1, { timeout: 15000 });
      } catch {
        const { line } = await app.state();
        const there = await evaluate(
          (name) => {
            const { x, y } = Arcline.app.board.where(name);
            return document.elementFromPoint(x, y)?.outerHTML.slice(0, 120);
          },
          move.slice(2, 4),
        );
        assert.fail(`${move} did not count after ${line.join(' ')}. On the square: ${there}`);
      }
    },
    paste: (text) =>
      evaluate((words) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', words);
        document.body.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
        );
      }, text),
    /** All moves of the line are rated. */
    rated: () =>
      page.waitForFunction(() => Arcline.app.E.ratings(Arcline.app.state.line).every(Boolean)),
    grades: () =>
      evaluate(() => Arcline.app.E.ratings(Arcline.app.state.line).map((r) => r && r.grade)),
    press: async (key, times = 1) => {
      for (let i = 0; i < times; i++) await page.keyboard.press(key);
    },
  };
  return app;
}
