/**
 * Decides which board is shown: 3D, unless the browser cannot do it or somebody prefers 2D.
 * Each board is a file of its own, so nobody loads the one that is not used.
 */
import { DESIGNS, FIRST_DESIGN } from '../board/designs.js';
import { read, setAddress, write } from './notes.js';
import { loadPart } from './offline.js';

const KEY = 'arcline board';
const DESIGN = 'arcline design';
const TOLD = 'arcline without 3d';
const PARAMETER = 'board'; // ?board=2d or ?board=3d wins over the stored choice

function wanted() {
  const asked = new URLSearchParams(location.search).get(PARAMETER);
  if (asked === '2d' || asked === '3d') return asked;
  try {
    const forNow = sessionStorage.getItem(KEY);
    if (forNow) return forNow;
  } catch {}
  return read(KEY) || '3d';
}

/**
 * Remembers the choice and starts again with it. The game itself is kept by memory.js.
 * @param {'2d'|'3d'} kind
 * @param {boolean} [once] only for this visit: the graphics card has given up, nobody has chosen
 */
export function switchBoard(kind, once = false) {
  const address = new URL(location.href);
  address.searchParams.delete(PARAMETER);
  let isSet = !once;
  try {
    if (once) sessionStorage.setItem(KEY, kind);
    else sessionStorage.removeItem(KEY);
    isSet = true;
  } catch {}
  if (!once || !isSet) write(KEY, kind);
  setAddress(address);
  location.reload();
}

/** The wood of the board, see board/designs.js. */
export function chosenDesign() {
  const id = read(DESIGN);
  return Object.hasOwn(DESIGNS, id) ? id : FIRST_DESIGN;
}
export const rememberDesign = (id) => write(DESIGN, id);

/** True the first time only: nobody wants to read on every visit that 3D does not work here. */
export function isNews(reason) {
  const isNew = read(TOLD) !== reason;
  if (isNew) write(TOLD, reason);
  return isNew;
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
