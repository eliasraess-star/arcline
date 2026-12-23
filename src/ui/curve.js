/**
 * The rating curve: White's winning chances over the whole game. Click, drag and arrow keys jump.
 * The marker follows at once, the board comes after. While it is still moving, only the last wish counts.
 */
import { winningChance } from '../chess/grading.js';
import { element, setAttribute, setAttributes } from './dom.js';
import { gradeWord, moveAloud, scoreText } from './wording.js';

const HEIGHT = 56;
const FROM_PLIES = 6; // shorter games need no curve
const PATHS = ['mid', 'ahead', 'line', 'inaccuracy', 'mistake', 'blunder', 'aim', 'now'];

// Mate on the board: whoever moved last has won
const chance = (rating, index) =>
  winningChance(rating.score.mate === 0 ? { mate: index % 2 ? -1 : 1 } : rating.score);

/**
 * @param {object} options
 * @param {(ply: number, dragging: boolean) => Promise<boolean>} options.jump false when it did not work
 */
export function createCurve({ parent, jump, isBusy }) {
  const curve = element('div', 'curve', parent);
  curve.tabIndex = 0;
  curve.hidden = true;
  setAttributes(curve, {
    role: 'slider',
    'aria-label': 'Position in the game',
    'aria-valuemin': 0,
  });
  curve.innerHTML = `<svg height="${HEIGHT}" aria-hidden="true" focusable="false">${PATHS.map(
    (name) => `<path class="curve__${name}"/>`,
  ).join('')}<circle class="curve__dot" r="4.25"/></svg>`;
  const nodes = curve.querySelectorAll('path');
  const path = Object.fromEntries(PATHS.map((name, i) => [name, nodes[i]]));
  const dot = curve.querySelector('circle');

  let view = null;
  let wish = null; // the wanted half-move, while the board is still on its way
  let inUse = false; // whoever uses the curve keeps it, also over positions with paths
  let grip = null;
  const target = () => (wish == null ? view.ply : wish);

  function draw(next = view) {
    view = next;
    const ratings = (view.engine && view.ratings) || [];
    const count = view.line.length;
    if (wish != null) wish = Math.min(wish, count);
    curve.hidden =
      count < FROM_PLIES || !ratings.length || (view.routes.length > 0 && !inUse) || false;
    if (curve.hidden) return;

    const width = curve.clientWidth;
    const x = (ply) => Number(((ply / count) * width).toFixed(1));
    const y = (percent) => Number((HEIGHT - 3 - ((HEIGHT - 6) * percent) / 100).toFixed(1));
    const now = target();
    const d = { line: '', ahead: '', inaccuracy: '', mistake: '', blunder: '' };
    let last = null;
    let dotY = y(50);
    // Gaps stay open. A single value between two gaps becomes a point, thanks to the round line ends
    ratings.forEach((rating, i) => {
      if (!rating) {
        last = null;
        return;
      }
      const ply = i + 1;
      const height = y(chance(rating, i));
      const here = `${x(ply)} ${height}`;
      const part = ply <= now ? 'line' : 'ahead';
      if (!last) d[part] += `M${here}h0`;
      else if (ply === now + 1) d[part] += `M${last}L${here}`;
      else d[part] += `L${here}`;
      last = here;
      if (d[rating.grade] != null) d[rating.grade] += `M${here}h0`;
      if (ply === now) dotY = height;
    });
    for (const name in d) setAttribute(path[name], 'd', d[name]);
    setAttribute(path.mid, 'd', `M0 ${y(50)}H${width}`);
    setAttribute(path.now, 'd', `M${x(now)} 0V${HEIGHT}`);
    setAttributes(dot, { cx: x(now), cy: dotY });
    dot.classList.toggle('is-open', !!now && !ratings[now - 1]);
    curve.classList.toggle('is-dense', width / count < 2.5);

    const rating = ratings[now - 1];
    const words = now
      ? [
          moveAloud(view.line, now - 1),
          rating && gradeWord(rating.grade),
          rating && scoreText(rating.score),
        ]
      : ['Starting position'];
    setAttributes(curve, {
      'aria-valuemax': count,
      'aria-valuenow': now,
      'aria-valuetext': words.filter(Boolean).join(', '),
    });
  }

  function seek(ply) {
    wish = Math.max(0, Math.min(view.line.length, ply));
    inUse = true;
    draw();
    follow();
  }
  async function follow() {
    if (wish == null || isBusy()) return;
    if (wish === view.ply) {
      wish = null;
      return;
    }
    const moved = await jump(wish, !!grip);
    if (moved === false && !isBusy()) {
      wish = null;
      draw();
    }
  }

  const plyAt = (event) => {
    const box = curve.getBoundingClientRect();
    return Math.round(((event.clientX - box.left) / box.width) * view.line.length);
  };
  curve.addEventListener('pointerdown', (event) => {
    if (event.button || !event.isPrimary) return;
    grip = { x: event.clientX, dragging: event.pointerType !== 'touch' };
    try {
      curve.setPointerCapture(event.pointerId);
    } catch {}
    if (grip.dragging) seek(plyAt(event));
  });
  curve.addEventListener('pointermove', (event) => {
    if (grip) {
      grip.dragging ||= Math.abs(event.clientX - grip.x) > 4;
      const ply = plyAt(event);
      if (grip.dragging && ply !== target()) seek(ply);
    } else if (event.pointerType !== 'touch') {
      const count = view.line.length;
      const ply = Math.max(0, Math.min(count, plyAt(event)));
      const x = ((ply / count) * curve.clientWidth).toFixed(1);
      setAttribute(path.aim, 'd', `M${x} 0V${HEIGHT}`);
    }
  });
  curve.addEventListener('pointerleave', () => setAttribute(path.aim, 'd', null));
  // With a finger only letting go counts, because a vertical swipe scrolls the page
  curve.addEventListener('pointerup', (event) => {
    if (!grip) return;
    const ply = plyAt(event);
    grip = null;
    seek(ply);
  });
  curve.addEventListener('pointercancel', () => {
    grip = null;
  });
  curve.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const ply = target();
    const wanted = {
      ArrowLeft: ply - 1,
      ArrowDown: ply - 1,
      ArrowRight: ply + 1,
      ArrowUp: ply + 1,
      PageDown: ply - 10,
      PageUp: ply + 10,
      Home: 0,
      End: view.line.length,
    }[event.key];
    if (wanted == null) return;
    event.preventDefault();
    seek(wanted);
  });
  // Any other input lets go of the curve at the next drawing
  for (const name of ['pointerdown', 'keydown']) {
    document.addEventListener(
      name,
      (event) => {
        if (event.key !== 'Tab' && !curve.contains(event.target)) inUse = false;
      },
      true,
    );
  }

  return {
    node: curve,
    draw,
    follow,
    get isInUse() {
      return inUse;
    },
    get hasWish() {
      return wish != null;
    },
  };
}
