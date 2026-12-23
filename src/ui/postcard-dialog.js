/** The dialog for sharing: the postcard and what can be done with it, with the link and with the game. */
import { button, element, focusOn, setAttribute, setText } from './dom.js';
import { icon } from './icons.js';
import {
  canSharePicture,
  copySelected,
  copyText,
  pictureUrl,
  savePicture,
  sharePicture,
} from './sharing.js';

const DONE_TIME = 1800;

/** @param {{actions: object, onClose: () => void}} options */
export function createPostcardDialog({ actions, onClose }) {
  const dialog = element('dialog', 'postcard', document.body);
  dialog.setAttribute('aria-label', 'Share this position');
  const picture = element('img', 'postcard__img', dialog);
  picture.width = 1200;
  picture.height = 1500;
  const tools = element('div', 'postcard__tools', dialog);
  const jobs = [];
  let openedAt = 0;
  // Browsers from before 2022 do not know dialogs: there it is a plain layer over the page
  const isPlain = !dialog.showModal;
  dialog.classList.toggle('postcard--plain', isPlain);
  const isOpen = () => dialog.hasAttribute('open');
  function close() {
    if (!isPlain) return dialog.close();
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new Event('close'));
  }

  const addTool = (symbol, word, label, run) => {
    const tool = button('icon-btn', tools, run);
    tool.innerHTML = icon(symbol);
    tool.setAttribute('aria-label', label);
    element('span', 'icon-btn__word', tool).textContent = word;
    return tool;
  };

  /**
   * One job. It runs right in the click, as Safari wants it. When it worked, a tick shows for a moment.
   * run returns true, false (failed) or null (the person closed the share sheet: say nothing)
   */
  function addJob({ symbol, word, label, done = 'Copied', failed = 'Copy failed', run }) {
    const tool = addTool(symbol, word, label, async () => {
      let result = false;
      try {
        result = await run();
      } catch {}
      if (!isOpen() || result === null) return;
      show('');
      if (!result) void tool.offsetWidth; // start the little shake again
      show(result ? 'done' : 'failed');
      if (result) timer = setTimeout(() => show(''), DONE_TIME);
    });
    tool.setAttribute('aria-live', 'polite');
    let timer = 0;
    function show(state) {
      clearTimeout(timer);
      tool.classList.toggle('is-done', state === 'done');
      tool.classList.toggle('is-failed', state === 'failed');
      tool.querySelector('svg').outerHTML = icon(state === 'done' ? 'done' : symbol);
      const words = { done, failed }[state];
      setText(tool.lastChild, state ? words.split('.')[0] : word);
      setAttribute(tool, 'aria-label', words || label);
      setAttribute(tool, 'title', state === 'failed' ? failed : null);
    }
    jobs.push(show);
    return tool;
  }

  const link = addJob({
    symbol: 'link',
    word: 'Link',
    label: 'Copy link to this position',
    run: () => copyText(actions.link(), dialog),
  });
  const copy = addJob({
    symbol: 'copy',
    word: 'Copy',
    label: 'Copy the postcard',
    failed: 'Copy failed. Right-click or long-press the picture to save it',
    run: async () => (await actions.copy()) || copySelected(picture),
  });
  addJob({
    symbol: 'save',
    word: 'Save',
    label: 'Save the postcard',
    done: 'Saved',
    failed: 'Not saved',
    run: () => savePicture(actions.picture()),
  });
  const pgn = addJob({
    symbol: 'pgn',
    word: 'PGN',
    label: 'Copy the game as PGN',
    run: () => copyText(actions.pgn(), dialog),
  });
  const share = addJob({
    symbol: 'share',
    word: 'Send',
    label: 'Send the postcard with another app',
    done: 'Sent',
    failed: 'Not sent',
    run: () => sharePicture(actions.picture()),
  });
  addTool('close', 'Close', 'Close', close);

  // The second click of a double click does not close it again at once
  dialog.addEventListener('click', (event) => {
    const isBackdrop = event.target === dialog;
    if (isBackdrop && event.detail < 2 && event.timeStamp - openedAt > 400) close();
  });
  dialog.addEventListener('close', () => {
    for (const show of jobs) show('');
    picture.removeAttribute('src');
    onClose();
  });

  return {
    isOpen,
    close() {
      if (isOpen()) close();
    },
    /**
     * @param {HTMLCanvasElement} canvas the postcard
     * @param {{words: string, hasMoves: boolean}} about what it shows
     */
    open(canvas, { words, hasMoves }) {
      picture.alt = words || 'Postcard';
      picture.src = pictureUrl(canvas);
      link.hidden = !/^https?:/.test(actions.link());
      pgn.hidden = !hasMoves;
      share.hidden = !canSharePicture(canvas);
      if (isPlain) dialog.setAttribute('open', '');
      else if (!isOpen()) dialog.showModal();
      openedAt = performance.now();
      focusOn(link.hidden ? copy : link);
    },
  };
}
