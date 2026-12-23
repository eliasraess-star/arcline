/**
 * Understands a pasted text: a PGN, a list of moves, a link. Says in plain words what is wrong
 * when only a part of it, or nothing at all, can be shown.
 */
import { MOST } from './links.js';
import { tidyText } from './move-text.js';

const LONGEST = 1e6; // characters that are read at most
const ATTEMPTS = 20;
const LONG_TEXT = 160; // characters; whoever pastes more than that has not typed a search

const FIRST_TAG = /\[\s{0,9}[A-Za-z]\w{0,40}\s{1,9}"/;
/** A game that starts somewhere in the text */
const FIRST_MOVE = /(^|[^\d.])1\s{0,3}[.\u2026)]{1,3}\s{0,3}(?=[a-hkns][a-h1-8])/gi;
/** Written like a move, possible or not: 'Nf9', 'Zz9', 'O-O'. Not 'dragon', not 'B90' */
const MOVE_LIKE =
  /^(?:[a-z]?[a-z]?\d?[x:-]?[a-z]\d(?:=?[a-z])?|[0o]-[0o](?:-[0o])?|ooo?)[+#]{0,2}$/i;
const MOVES_FOLLOW = /(?:^|[^\w])(?:[a-hKQRBN][a-h1-8x-]{0,5}[1-8]|O-O)/;
const LINK = /(?:^\s{0,99}|:\/\/[^\s#]{0,300})#([\w.~=%-]{2,9000})/;

/**
 * @typedef {object} Problem
 * @property {'illegal'|'position'|'variant'|'cut'|'unreadable'} code
 *   illegal     a move that is not possible, or could mean more than one piece
 *   position    the game starts from another position
 *   variant     the game has other rules
 *   cut         something is missing at the end or at the beginning
 *   unreadable  there are no moves, or a word that is not a move
 * @property {number} ply number of half-moves before the problem
 * @property {string} move the text in question, or ''
 * @property {string} message for people, in plain English
 */

/** 'Move 14' or 'Move 14 for Black' */
const moveName = (ply) => `Move ${(ply >> 1) + 1}${ply % 2 ? ' for Black' : ''}`;

/** What happened to everything before the problem */
function rest(ply) {
  if (!ply) return '';
  if (ply < 3) return ' The move before it is on the board.';
  if (ply % 2) return ' The moves before it are on the board.';
  return ` The ${ply / 2} moves before it are on the board.`;
}

function problem(code, ply, move, message) {
  return { code, ply, move, message };
}

/**
 * @param {ReturnType<import('./game-reader.js').createGameReader>} reader
 * @param {(link: string) => object|null} decode see links.js
 */
export function createGameParser(reader, decode) {
  /** Is the word the beginning of a legal move that breaks off? */
  function isCutMove(reading, text) {
    const { word, at } = reading;
    if (text.slice(at + word.length).trim() || !/^[a-hKQRBNO]/.test(word)) return false;
    return reader.game.moves().some((san) => san.startsWith(word));
  }

  /** The reason why the reading stopped too early, or null when everything is there */
  function explain(reading, text) {
    const { line, stop, word, at, head } = reading;
    const ply = line.length;
    if (stop === 'variant') {
      const name = head.variant.replace(/\s+/g, ' ').slice(0, 30);
      const message = `This is a game of ${name}, and Arcline only knows standard chess.`;
      return problem('variant', 0, '', message);
    }
    if (stop === 'position') {
      const message =
        'This game starts from a position of its own. Arcline only shows games from the usual starting position.';
      return problem('position', 0, '', message);
    }
    if (stop === 'middle') {
      const message = `This text starts at move ${reading.first}, the moves before it are missing.`;
      return problem('cut', 0, '', message);
    }
    if (stop === 'null') {
      return problem(
        'illegal',
        ply,
        word,
        `${moveName(ply)} is missing, a turn cannot be skipped.${rest(ply)}`,
      );
    }
    if (stop === 'word') return explainWord(reading, text);
    if (ply >= MOST && MOVES_FOLLOW.test(text.slice(at, at + 2000))) {
      const message = `This game is very long. Its first ${MOST / 2} moves are on the board.`;
      return problem('cut', ply, '', message);
    }
    if (reading.unclosed) {
      const message = `The text ends in the middle of a comment after move ${Math.ceil(ply / 2)}. The moves up to there are on the board.`;
      return problem('cut', ply, '', message);
    }
    // A PGN always ends with the result. If the head has one and the end does not, a part is missing
    const decided = /^(?:1-0|0-1|1\/2-1\/2)$/.test(head.result || '');
    if (decided && !reading.result && !reader.game.game_over()) {
      const message = `The text ends after move ${Math.ceil(ply / 2)} without a result, so the end of the game may be missing.`;
      return problem('cut', ply, '', message);
    }
    return null;
  }

  function explainWord(reading, text) {
    const { line, word, at } = reading;
    const ply = line.length;
    if (reading.ambiguous) {
      const message = `${moveName(ply)}, ${word}, fits more than one piece.${rest(ply)}`;
      return problem('illegal', ply, word, message);
    }
    if (isCutMove(reading, text)) {
      const message = `The text breaks off in the middle of move ${(ply >> 1) + 1}.${ply ? ' Everything before it is on the board.' : ''}`;
      return problem('cut', ply, word, message);
    }
    if (MOVE_LIKE.test(word)) {
      return problem(
        'illegal',
        ply,
        word,
        `${moveName(ply)}, ${word}, is not possible.${rest(ply)}`,
      );
    }
    // Words after the last move are just words, unless the game goes on behind them
    const goesOn = /\d{1,3}\s{0,3}\./.test(text.slice(at, at + 5000));
    if (!reading.tags && !goesOn) return null;
    const message = `${moveName(ply)}, “${word}”, cannot be read.${rest(ply)}`;
    return problem('unreadable', ply, word, message);
  }

  /**
   * Was that clearly a game, even if it breaks off? A search word must never pass.
   * @param {boolean} [inProse] found somewhere in a text
   */
  function isGame(reading, inProse) {
    const { line, stop, word, tags, numbers } = reading;
    const count = line.length;
    if (!count || ['position', 'variant', 'middle'].includes(stop)) return false;
    if (tags) return true;
    if (stop === 'end') return !inProse || count > 1;
    const isMove = stop === 'null' || MOVE_LIKE.test(word);
    return count > 5 || (count > 1 && numbers > 1) || (isMove && (count > 1 || !inProse));
  }

  /** A clear reason why there is nothing to show, or null when the text may be a search */
  function explainNothing(reading, text) {
    if (reading.stop === 'variant' || reading.stop === 'position') return explain(reading, text);
    const moves = text.match(new RegExp(MOVES_FOLLOW.source, 'g')) || [];
    if (reading.stop === 'middle' && moves.length > 1) return explain(reading, text);
    if (/^\s*(?:https?:\/\/|www\.)\S+\s*$/.test(text)) {
      const message =
        'This is a link to another page. Paste the moves of the game or its PGN instead.';
      return problem('unreadable', 0, '', message);
    }
    if (reading.stop === 'word' && !reading.line.length && MOVE_LIKE.test(reading.word)) {
      const { numbers, tags, word } = reading;
      if (numbers || tags) {
        const message = `Move 1, ${word}, is not possible from the starting position.`;
        return problem('illegal', 0, word, message);
      }
    }
    if (reading.tags || FIRST_TAG.test(text)) {
      return problem('unreadable', 0, '', 'This game has no moves that can be read.');
    }
    if (text.trim().length > LONG_TEXT) {
      return problem('unreadable', 0, '', 'There are no chess moves in this text.');
    }
    return null;
  }

  /**
   * Reads a pasted text.
   * @param {string} input
   * @returns {{line: string[], ply?: number, problem: Problem|null} | null} null when the text is
   *   not a game at all, a search for example. `ply` only comes with links. With a problem, `line`
   *   holds the moves before it, perhaps none.
   */
  function parse(input) {
    if (typeof input !== 'string') return null;
    const text = tidyText(input.slice(0, LONGEST));
    const tag = text.search(FIRST_TAG);
    const link = tag < 0 && LINK.exec(text);
    const linked = link && decode(link[1]);
    if (linked) return linked;
    if (text.length < 99 && /^[A-H][1-8]$/.test(text.trim())) return null; // rather an ECO code

    const first = reader.read(text, 0, MOST);
    const answer = (reading) => ({ line: reading.line, problem: explain(reading, text) });
    if (isGame(first)) return answer(first);
    let failed = first;
    if (tag > 0 && !first.tags) {
      failed = reader.read(text, tag, MOST);
      if (isGame(failed)) return answer(failed);
    }
    if (!['position', 'variant'].includes(failed.stop)) {
      FIRST_MOVE.lastIndex = 0;
      for (let k = 0, found; k < ATTEMPTS && (found = FIRST_MOVE.exec(text)); k++) {
        const reading = reader.read(text, found.index + found[1].length, MOST);
        if (isGame(reading, true)) return answer(reading);
      }
    }
    const reason = explainNothing(failed, text);
    return reason && { line: [], problem: reason };
  }

  return { parse };
}
