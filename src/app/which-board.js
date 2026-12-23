/**
 * Decides which board is shown: 3D, unless the browser cannot do it or somebody prefers 2D.
 * Each board is a file of its own, so nobody loads the one that is not used.
 */
import { DESIGNS, FIRST_DESIGN } from '../board/designs.js';
import { loadPart } from './offline.js';

const KEY = 'arcline board';
const DESIGN = 'arcline design';
const PARAMETER = 'board'; // ?board=2d or ?board=3d wins over the stored choice

function wanted() {
  const asked = new URLSearchParams(location.search).get(PARAMETER);
  if (asked === '2d' || asked === '3d') return asked;
  try {
    return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '3d';
  } catch {
    return '3d';
  }
}

/**
 * Remembers the choice and starts again with it. The game itself is kept by memory.js.
 * @param {'2d'|'3d'} kind
 * @param {boolean} [once] only for this visit: the graphics card has given up, nobody has chosen
 */
export function switchBoard(kind, once = false) {
  const address = new URL(location.href);
  address.searchParams.delete(PARAMETER);
  try {
    if (once) sessionStorage.setItem(KEY, kind);
    else {
      sessionStorage.removeItem(KEY);
      localStorage.setItem(KEY, kind);
    }
  } catch {
    address.searchParams.set(PARAMETER, kind);
  }
  history.replaceState(null, '', address);
  location.reload();
}

/** The wood of the board, see board/designs.js. */
export function chosenDesign() {
  try {
    const id = localStorage.getItem(DESIGN);
    return Object.hasOwn(DESIGNS, id) ? id : FIRST_DESIGN;
  } catch {
    return FIRST_DESIGN;
  }
}
export function rememberDesign(id) {
  try {
    localStorage.setItem(DESIGN, id);
  } catch {}
}

/** @returns {Promise<{board, reason}>} reason: why it is 2D although 3D was wanted, otherwise null */
export async function openBoard(options) {
  let reason = null;
  if (wanted() === '3d') {
    try {
      const { createBoard } = await loadPart(() => import('../board/board3d.js'));
      return { board: createBoard(options), reason };
    } catch (error) {
      if (error.code !== 'webgl') console.error(error);
      reason = error.code === 'webgl' ? 'webgl' : 'failed';
    }
  }
  const { createBoard } = await loadPart(() => import('../board/board2d.js'));
  return { board: createBoard(options), reason };
}
