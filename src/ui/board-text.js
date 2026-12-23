/** The board for screen readers: all pieces as text, and the last move as an announcement. */
import { element, setText, textElement } from './dom.js';
import { moveAloud, positionAloud } from './wording.js';

/** @param {{stage: HTMLElement, card: HTMLElement}} options the text stands right after the stage */
export function createBoardText({ stage, card }) {
  const section = document.createElement('section');
  section.className = 'said';
  section.setAttribute('aria-label', 'Position on the board');
  const turn = element('p', '', section);
  const white = element('p', '', section);
  const black = element('p', '', section);
  if (stage) stage.after(section);
  const announcement = textElement('p', 'said', card, '');
  announcement.setAttribute('aria-live', 'polite');

  return {
    draw({ fen, line, ply, over }) {
      setText(announcement, ply ? moveAloud(line, ply - 1) : '');
      section.hidden = !fen;
      if (!fen) return;
      const position = positionAloud(fen);
      setText(turn, over ? 'The game is over' : position.turn);
      setText(white, `White: ${position.white}`);
      setText(black, `Black: ${position.black}`);
    },
  };
}
