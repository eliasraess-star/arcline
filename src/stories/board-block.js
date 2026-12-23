/** The boards of a story: a plate with the position, its controls and the moves beside it. */
import { diagram } from './diagram.js';
import { template, markup } from './html.js';
import { boardLink, lineText } from './line.js';
import { plain } from './prose.js';

/**
 * The moves as a list, one entry per full move. Without JavaScript the remarks stand between
 * the moves as in a chess book; with it they appear beside the board instead.
 */
function score(line, { from = 0, moments = [], notes }) {
  const remarks = new Map(moments.map((moment) => [moment.ply, moment]));
  const rows = [];
  for (let i = from - (from % 2); i < line.length; i += 2) {
    const plies = [i + 1, i + 2].filter((ply) => ply > from && ply <= line.length);
    rows.push(
      template`<li><span class="score__no">${i / 2 + 1}${plies[0] % 2 ? '.' : '…'}</span>${plies.map(
        (ply) => template` <span data-ply="${ply}">${line[ply - 1]}</span>`,
      )}</li>\n`,
    );
    for (const ply of plies) {
      const moment = remarks.get(ply);
      if (!moment) continue;
      rows.push(
        template`<li class="remark" data-moment="${ply}" data-label="${moment.label}">${plies[1] && ply % 2 ? template`<b>${moment.label}</b> ` : ''}${notes.text(moment.text)}</li>\n`,
      );
    }
  }
  return template`<ol class="score" role="list" aria-label="Moves">${rows}</ol>`;
}

const plate = (placement, label) =>
  template`<div class="plate" data-plate>${markup(diagram(placement, label))}</div>`;

const bar = template`<div class="bar" data-bar hidden>
<button type="button" data-do="back"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>Back</button>
<button type="button" data-do="play">Play</button>
<button type="button" data-do="forward">Forward<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button>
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
<h3>${plain(variation.name)}</h3>
${score(variation.line, { from: variation.from < variation.line.length ? variation.from : 0, notes })}
<p>${notes.text(variation.text)}</p>
<p class="line__do"><button type="button" class="link" data-do="pick" hidden>Show on the board</button>${open(variation.line, variation.line.length, root)}</p>
</div>`,
)}
</div>
</div>`;
}

export function gameBlock(story, game, { notes, root }) {
  const { line, start, moments } = game;
  return template`<div class="viewer viewer--game" data-viewer data-start="${start}" data-begin="${game.arrives ? `The ${plain(story.name)} is on the board.` : ''}" role="group" tabindex="-1" aria-label="${plain(game.white)} against ${plain(game.black)} on the board">
<div class="viewer__board">
${plate(game.placement, start ? `Position after ${lineText(line.slice(0, start))}. ` : '')}
${bar}
</div>
<div class="viewer__side" data-line data-moves="${line.join(' ')}">
<div class="moment" data-remark hidden></div>
${score(line, { moments, notes })}
<p class="viewer__open">${open(line, line.length, root)}</p>
</div>
</div>`;
}
