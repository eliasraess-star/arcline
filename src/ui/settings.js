/** Settings: 3D or 2D, the wood of the board, sound. Everything counts at once and is remembered. */
import { button, element, setAttribute, setText, textElement } from './dom.js';
import { icon } from './icons.js';

const VIEWS = [
  ['3d', '3D'],
  ['2d', '2D'],
];

/**
 * @param {object} options
 * @param {HTMLElement} options.opener
 * @param {{id: string, name: string, colours: string[]}[]} options.designs
 * @param {{view: Function, design: Function, sound: Function}} options.actions
 * @param {() => void} options.startIntro
 * @param {() => void} options.openAbout
 */
export function createSettings({ sheets, opener, designs, actions, startIntro, openAbout }) {
  const sheet = sheets.add({ id: 'settings', label: 'Settings', openers: [opener] });
  textElement('h2', 'about__hello', sheet.node, 'Settings');
  const body = element('div', 'settings__body', sheet.node);

  /** Real radio buttons, so the arrow keys and screen readers know what to do. */
  function choice(name, title, className, options, choose) {
    const group = element('fieldset', `choice ${className}`, body);
    textElement('legend', 'choice__title', group, title);
    const row = element('div', 'choice__row', group);
    return options.map(({ id, label, sample }) => {
      const option = element('label', 'choice__option', row);
      const input = element('input', 'said', option);
      Object.assign(input, { type: 'radio', name, value: id });
      input.addEventListener('change', () => choose(id));
      if (sample) option.append(sample);
      textElement('span', 'choice__word', option, label);
      return input;
    });
  }
  const mark = (inputs, id) => {
    for (const input of inputs) input.checked = input.value === id;
  };

  const views = choice(
    'view',
    'View',
    'choice--view',
    VIEWS.map(([id, label]) => ({ id, label })),
    actions.view,
  );
  const woods = choice(
    'design',
    'Board',
    'choice--design',
    designs.map(({ id, name, colours: [light, dark, frame] }) => {
      const sample = element('span', 'choice__sample');
      sample.style.setProperty('--light', light);
      sample.style.setProperty('--dark', dark);
      sample.style.setProperty('--frame', frame);
      return { id, label: name, sample };
    }),
    actions.design,
  );

  const rows = element('div', 'about__rows', body);
  const row = (words, run) => {
    const line = button('about__row', rows, run);
    textElement('span', '', line, words);
    return { line, value: element('span', 'about__value', line) };
  };
  const sound = row('Sound', () => actions.sound());
  const intro = row('Introduction', () => {
    sheets.shut(false);
    startIntro();
  });
  setText(intro.value, 'Show again');
  row('About Arcline and Elias Raess', openAbout).line.insertAdjacentHTML(
    'beforeend',
    icon('onward'),
  );

  return {
    sheet,
    draw({ sound: isOn, flat, design }) {
      setText(sound.value, isOn ? 'On' : 'Off');
      setAttribute(sound.line, 'aria-pressed', !!isOn);
      mark(views, flat ? '2d' : '3d');
      mark(woods, design);
    },
  };
}
