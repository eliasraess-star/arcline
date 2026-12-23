/**
 * The set of pieces in full detail. The board itself loads the simplified meshes in ../slim.js,
 * which tools/bake-pieces.js makes from these. After a change here: node tools/bake-pieces.js
 */
import { bishopHead, knightHead } from './carved.js';
import { bishopBody, king, knightFoot, pawn, queen, rook, sphere } from './turned.js';

/** @returns {Record<string, import('three').BufferGeometry[]>} the parts of every type of piece */
export function pieceModels() {
  return {
    p: pawn(),
    r: rook(),
    q: queen(),
    k: king(),
    b: [bishopBody(), bishopHead(), sphere(0.036, 0, 1.058, 0, 32, 24)],
    n: [
      knightFoot(),
      knightHead(),
      sphere(0.0185, 0.077, 0.739, 0.079, 24, 18),
      sphere(0.0185, 0.077, 0.739, -0.079, 24, 18),
    ],
  };
}
