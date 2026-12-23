/** The ten symbols. The first row is for playing and stays in reach on a phone, the second for the rest. */
import { button, element, isOff, setAttribute, setText } from './dom.js';
import { icon } from './icons.js';

const LEVELS = 3;

/**
 * @param {object} options
 * @param {Record<string, Function>} options.run what each button does
 * @param {() => boolean} options.isBusy the board is moving: only a few buttons work meanwhile
 */
export function createTools({ card, tooltip, run, isBusy }) {
  const node = element('div', 'tools', card);
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', 'Actions');

  // label is for screen readers, tip and key for the tooltip. always: works while the board is moving
  const add = (name, { label, tip, key, word, always }) => {
    const tool = button('icon-btn', node, (event) => {
      if (!isOff(tool) && (always || !isBusy())) run[name](event);
    });
    tool.innerHTML = icon(name);
    tool.setAttribute('aria-label', label);
    tool.dataset.tip = tip;
    if (key) tool.dataset.key = key;
    element('span', 'icon-btn__word', tool).textContent = word;
    tooltip.attach(tool);
    return tool;
  };
  const buttons = {
    back: add('back', {
      label: 'Take back one move (Backspace)',
      tip: 'Take back a move',
      key: 'Backspace',
      word: 'Back',
    }),
    forward: add('forward', {
      label: 'Step forward one move (full stop)',
      tip: 'Step forward',
      key: '.',
      word: 'Forward',
    }),
    openings: add('openings', {
      label: 'Openings',
      tip: 'Openings: search, picks, stories',
      word: 'Openings',
      always: true,
    }),
    random: add('random', {
      label: 'Play a random move',
      tip: 'Play a random move',
      word: 'Random',
    }),
    reset: add('reset', {
      label: 'New: back to the starting position',
      tip: 'Back to the starting position',
      word: 'New',
    }),
    flip: add('flip', {
      label: 'Turn the board around',
      tip: 'Turn the board around',
      word: 'Turn',
      always: true,
    }),
    opponent: add('opponent', { label: 'Opponent', tip: 'Opponent', word: 'Opponent' }),
    evaluate: add('evaluate', {
      label: 'Evaluate the moves',
      tip: 'Evaluation',
      word: 'Evaluate',
      always: true,
    }),
    share: add('share', {
      label: 'Share this position: link, postcard or PGN',
      tip: 'Share: link, postcard, PGN',
      word: 'Share',
    }),
    settings: add('settings', {
      label: 'Settings',
      tip: 'Settings: view, board, sound',
      word: 'Settings',
      always: true,
    }),
  };
  const dots = buttons.opponent.querySelectorAll('.dot');

  function setWords(tool, label, tip, word) {
    setAttribute(tool, 'aria-label', label);
    if (word) setText(tool.lastChild, word);
    if (tool.dataset.tip === tip) return;
    tool.dataset.tip = tip;
    tooltip.refresh(tool);
  }

  function drawOpponent({ foe: level = 0, side, thinking }) {
    const tool = buttons.opponent;
    const colour = side === 'b' ? 'White' : 'Black';
    tool.classList.toggle('is-on', level > 0);
    tool.classList.toggle('is-thinking', !!thinking);
    dots.forEach((dot, i) => dot.classList.toggle('is-on', i < level));
    setWords(
      tool,
      `Opponent: ${level ? `level ${level} of ${LEVELS}, plays ${colour}` : 'off'}`,
      level ? `Level ${level} of ${LEVELS}, plays ${colour}` : 'Play against an opponent',
      level ? `Level ${level}` : 'Opponent',
    );
  }

  // On a phone only the first row is always in view. The second one stands at the very end of the page
  const reveal = () => scrollTo(0, document.documentElement.scrollHeight);
  node.addEventListener('focusin', (event) => {
    if (event.target.getBoundingClientRect().bottom > innerHeight) reveal();
  });

  return {
    node,
    buttons,
    reveal,
    draw(view, hasMoves) {
      setAttribute(buttons.back, 'aria-disabled', view.canBack ? null : 'true');
      setAttribute(buttons.forward, 'aria-disabled', view.canForward ? null : 'true');
      setAttribute(buttons.random, 'aria-disabled', view.over ? 'true' : null);
      setAttribute(buttons.reset, 'aria-disabled', view.canBack || hasMoves ? null : 'true');
    },
    /** Opponent and evaluation, which may change without a new position. */
    drawState(view) {
      drawOpponent(view);
      const on = !!view.engine;
      if (buttons.evaluate.getAttribute('aria-pressed') === String(on)) return;
      buttons.evaluate.setAttribute('aria-pressed', on);
      buttons.evaluate.querySelector('svg').outerHTML = icon(on ? 'evaluate' : 'evaluateOff');
      setWords(buttons.evaluate, 'Evaluate the moves', `Evaluation is ${on ? 'on' : 'off'}`);
    },
  };
}
