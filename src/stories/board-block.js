/** The boards of a story: a plate with the position, its controls and the moves beside it. */
import { diagram, picture } from './diagram.js';
import { template, markup } from './html.js';
import { boardLink, lineText } from './line.js';
import { plain } from './prose.js';

/** The moves as a list, one entry per full move. */
function score(line, from = 0) {
  const rows = [];
  for (let i = from - (from % 2); i < line.length; i += 2) {
    const plies = [i + 1, i + 2].filter((ply) => ply > from && ply <= line.length);
    rows.push(
      template`<li><span class="score__no">${i / 2 + 1}${plies[0] % 2 ? '.' : '…'}</span>${plies.map(
        (ply) => template` <span data-ply="${ply}">${line[ply - 1]}</span>`,
      )}</li>\n`,
    );
  }
  return template`<ol class="score" role="list" aria-label="Moves">${rows}</ol>`;
}

/** The first moves of the opening, one picture each. */
export const stepsBlock = ({
  steps,
}) => template`<ol class="shots shots--${steps.length}" role="list">
${steps.map(
  (step) =>
    template`<li class="shot">${markup(picture(step, `The board after ${lineText(step.so)}`))}<p><b>${step.label}</b></p></li>\n`,
)}</ol>`;

/**
 * The moments of a game as pictures with their remarks. A click plays the move on the board above;
 * without JavaScript it opens the position in Arcline.
 */
const momentsBlock = (
  line,
  moments,
  { notes, root },
) => template`<ol class="shots shots--4 viewer__shots" role="list" aria-label="Key moments">
${moments.map(
  (moment) => template`<li class="shot" data-moment="${moment.ply}" data-label="${moment.label}">
<a class="shot__board" data-shot="${moment.ply}" href="${root}${boardLink(line, moment.ply)}" aria-label="${moment.label} on the board">${markup(picture(moment))}</a>
<p><b>${moment.label}</b> ${notes.text(moment.text)}</p>
</li>\n`,
)}</ol>`;

const plate = (placement, label) =>
  template`<div class="plate" data-plate>${markup(diagram(placement, label))}</div>`;

const bar = template`<div class="bar" data-bar hidden>
<button type="button" data-do="start" class="bar__arrow" aria-label="To the start"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12 3 7 8l5 5M4 3v10"/></svg></button>
<button type="button" data-do="back" class="bar__arrow" aria-label="One move back"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg></button>
<button type="button" data-do="play">Play</button>
<button type="button" data-do="forward" class="bar__arrow" aria-label="One move forward"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button>
<button type="button" data-do="end" class="bar__arrow" aria-label="To the end"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 3 5 5-5 5M12 3v10"/></svg></button>
<button type="button" data-do="turn" class="bar__right">Turn the board</button>
<button type="button" data-do="sound" aria-pressed="false">Sound</button>
</div>`;

const open = (line, ply, root) =>
  template`<a class="link" data-open href="${root}${boardLink(line, ply)}">Open in Arcline</a>`;

export function variationsBlock(story, { notes, root }) {
  const { line, placement } = story;
  return template`<div class="viewer" data-viewer data-start="${line.length}" role="group" tabindex="-1" aria-label="${plain(story.name)}: main variations on the board">
<div class="viewer__board">
${plate(placement, `${plain(story.name)}, ${lineText(line)}. `)}
${bar}
</div>
<div class="viewer__side lines">
${story.variations.map(
  (
    variation,
  ) => template`<div class="line" data-line data-name="${plain(variation.name)}" data-moves="${variation.line.join(' ')}">
<a class="shot__board" data-shot href="${root}${boardLink(variation.line)}" tabindex="-1" aria-hidden="true">${markup(picture(variation.shot))}</a>
<div class="line__text">
<h3>${plain(variation.name)}</h3>
${score(variation.line, variation.from < variation.line.length ? variation.from : 0)}
<p>${notes.text(variation.text)}</p>
<p class="line__do"><button type="button" class="link" data-do="pick" hidden>Show on the board</button>${open(variation.line, variation.line.length, root)}</p>
</div>
</div>`,
)}
</div>
</div>`;
}

export function gameBlock(story, game, { notes, root }) {
  const { line, start, moments } = game;
  return template`<div class="viewer viewer--game" data-viewer data-start="${start}" data-begin="${game.arrives ? `The ${plain(story.name)} is on the board.` : ''}" role="group" tabindex="-1" aria-label="${plain(game.white)} against ${plain(game.black)} on the board">
<div class="viewer__play">
<div class="viewer__board">
${plate(game.placement, start ? `Position after ${lineText(line.slice(0, start))}. ` : '')}
${bar}
</div>
<div class="viewer__side" data-line data-moves="${line.join(' ')}">
<div class="moment" data-remark hidden></div>
${score(line)}
<p class="viewer__open">${open(line, line.length, root)}</p>
</div>
</div>
${moments.length > 0 && momentsBlock(line, moments, { notes, root })}
</div>`;
}
