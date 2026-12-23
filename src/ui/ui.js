/* Oberfläche: Karte, Bewertungskurve, Symbole, Eröffnungsmenü mit Suche, Info, Kompass, Postkarten-Dialog. */
import { Engine } from '../chess/engine.js';
import { Postcard } from './postcard.js';
const PHONE = '(max-width:760px)';
const ROWS = 5;
const ROWS_PHONE = 3;
const GAP = 24;
const CURVE = 6; // CURVE: ab so vielen Halbzügen gibt es eine Kurve
const ABOUT =
  'Arcline by Elias Raess. Names: lichess, CC0. Stockfish, GPL-3. three.js, MIT. chess.js, BSD-2. Fonts, OFL.'
    .replace(/, /g, ',\u00a0')
    .replace(/-(?=\d)/g, '-\u2060'); // «GPL-3» bricht nicht um
const SOURCE = 'https://github.com/eliasraess-star/arcline';
const ASK = 'Search or paste a game';
// So beginnt eine Partie: PGN-Kopf, Link, Zugnummer oder ein Zug («e4», «Nf3», «e2e4»). Gross geschrieben ist «E4» ein halber ECO-Code
const GAME = /^\s*(?:\[|#|https?:|\d+\s*\.|(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?!\d)|O-O|0-0))/;

/* Symbolsatz: Raster 24, Strich 1.5, runde Enden, Zeichnung zwischen 3 und 21 */
const ICON = {
  back: '<path d="M8.5 4.5 4 9l4.5 4.5"/><path d="M4 9h10.75a5.25 5.25 0 0 1 0 10.5H9.5"/>',
  forward: '<path d="M15.5 4.5 20 9l-4.5 4.5"/><path d="M20 9H9.25a5.25 5.25 0 0 0 0 10.5h5.25"/>',
  random:
    '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path stroke-width="2.4" d="M8.6 8.6h0M15.4 8.6h0M12 12h0M8.6 15.4h0M15.4 15.4h0"/>',
  flip: '<path d="M11.75 3.75 19 8l-7.25 4.25L4.5 8z"/><path d="M3.25 12.5c0 3.7 3.6 6.5 8.5 6.5 4.6 0 8-2.5 8.4-6"/><path d="M17 14.5l3.1-2.6 1.15 3.6"/>',
  reset: '<path d="M4.2 4v5h5"/><path d="M4.6 9a8.25 8.25 0 1 1-.6 5"/>',
  openings:
    '<path d="M12 6.75C10 5.25 7 4.75 3.25 4.75v13c3.75 0 6.75.5 8.75 2 2-1.5 5-2 8.75-2v-13C17 4.75 14 5.25 12 6.75z"/><path d="M12 6.75v13"/>',
  postcard:
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M14.5 8.5h3v3.5h-3z"/><path d="M6.5 12.5h4M6.5 15.5h7"/>',
  rate: '<path d="M4.4 17.75a8.75 8.75 0 1 1 15.2 0"/><path d="M12 13.4l3.6-4.6"/><path stroke-width="2.4" d="M12 13.4h0"/>',
  unrated:
    '<path d="M4.4 17.75A8.75 8.75 0 0 1 5.6 7.4M8.7 5.3a8.75 8.75 0 0 1 11.8 9.9M14 10.9l1.6-2.1"/><path d="M4.5 4.5l15 15"/>',
  info: '<circle cx="12" cy="12" r="8.75"/><path d="M12 11.25v5"/><path stroke-width="2" d="M12 7.9h0"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
  done: '<path d="M4.5 12.75 9.75 18 19.5 7"/>',
  close: '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>',
  save: '<path d="M12 4v11.25M7.5 10.75l4.5 4.5 4.5-4.5"/><path d="M4.25 15.75v2.5a2 2 0 0 0 2 2h11.5a2 2 0 0 0 2-2v-2.5"/>',
  link: '<path d="M10 13.4a4.1 4.1 0 0 0 6.2.45l2.9-2.9a4.1 4.1 0 0 0-5.8-5.8L11.7 6.7"/><path d="M14 10.6a4.1 4.1 0 0 0-6.2-.45l-2.9 2.9a4.1 4.1 0 0 0 5.8 5.8l1.6-1.55"/>',
  pgn: '<path d="M13.75 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.75z"/><path d="M13.75 3.5v5.25H19M8.5 12.75h7M8.5 16.25h4.5"/>',
  share:
    '<path d="M12 14.75V3.75M8 7.5l4-4 4 4"/><path d="M8.25 10.75H7a2 2 0 0 0-2 2v5.75a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.75a2 2 0 0 0-2-2h-1.25"/>',
  sound:
    '<path d="M3.75 9.5v5h3.5l4.75 4v-13l-4.75 4z"/><path d="M15.4 9.1a4.1 4.1 0 0 1 0 5.8M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path d="M3.75 9.5v5h3.5l4.75 4v-13l-4.75 4z"/><path d="M15.75 9.75l4.5 4.5M20.25 9.75l-4.5 4.5"/>',
  // Gegner: hohler Bauer = aus, voller = spielt mit, darunter ein bis drei Punkte für die Stufe
  foe: '<circle class="pawn" cx="12" cy="5.9" r="2.65"/><path class="pawn" d="M10.35 9.1c0 2.6-.9 4.3-3 5.5a.75.75 0 0 0 .35 1.4h8.6a.75.75 0 0 0 .35-1.4c-2.1-1.2-3-2.9-3-5.5z"/><path d="M9 9.1h6"/><path class="dot" d="M7.5 20.25h0"/><path class="dot" d="M12 20.25h0"/><path class="dot" d="M16.5 20.25h0"/>',
};
/* Urteile: Wort, Zeichen am Zug, Abzeichen im Raster 16. Form und Füllung unterscheiden sie auch ohne Farbe */
const ask = (x, y, k) =>
  `<g transform="translate(${x} ${y}) scale(${
    k
  })"><path d="M-1.9-2.1a1.95 1.95 0 1 1 2.95 1.7C.3.05 0 .45 0 1.15"/><path stroke-width="1.8" d="M0 3.35h0"/></g>`;
const GRADE = {
  best: [
    'Best move',
    '',
    '<path class="solid" d="M8 3.65l1.2 3.04 3.27.21-2.52 2.08.81 3.17L8 10.4l-2.76 1.75.81-3.17L3.53 6.9l3.27-.21z"/>',
  ],
  good: ['Good move', '', '<path d="M4.9 8.3l2.2 2.2 4.1-4.7"/>'],
  inaccuracy: [
    'Inaccuracy',
    '?!',
    `${ask(6.1, 7.85, 0.95)}<path d="M10.9 4.5v4.4"/><path stroke-width="1.8" d="M10.9 11.05h0"/>`,
  ],
  mistake: ['Mistake', '?', ask(8, 7.85, 1.12)],
  blunder: ['Blunder', '??', ask(5.35, 7.85, 0.9) + ask(10.75, 7.85, 0.9)],
};
const word = (g) => (GRADE[g] ? GRADE[g][0] : '');
const sign = (g) => (GRADE[g] ? GRADE[g][1] : '');
const also = (g) => (g ? `, ${word(g).toLowerCase()}` : '');
const badge = (g) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="7.4"/>${
    GRADE[g] ? GRADE[g][2] : ''
  }</svg>`;
// Wert aus Sicht von Weiss: +0.3, −1.2, M3, −M3. Steht das Matt schon auf dem Brett: nichts
const value = (s) => {
  if (s.mate != null) return s.mate ? `${s.mate < 0 ? '\u2212' : ''}M${Math.abs(s.mate)}` : '';
  const v = (Math.abs(s.cp) / 100).toFixed(1);
  return (+v ? (s.cp < 0 ? '\u2212' : '+') : '') + v;
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON[k]}</svg>`;

const el = (tag, cls, parent) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (parent) parent.appendChild(n);
  return n;
};
// Nur bei Änderung schreiben: hält Fokus, Übergänge und aria-live ruhig
const text = (n, s) => {
  if (n.textContent !== s) n.textContent = s;
};
const attr = (n, k, v) => {
  if (v == null) {
    if (n.hasAttribute(k)) n.removeAttribute(k);
  } else if (n.getAttribute(k) !== String(v)) n.setAttribute(k, v);
};
// Zugnummer für Vorleser: «12. Nf3», «12... Nc6»
const said = (line, i) => (i >> 1) + 1 + (i % 2 ? '... ' : '. ') + line[i];
const label = (n, aria, title) => {
  attr(n, 'aria-label', aria);
  attr(n, 'title', title || aria);
};
const focus = (n) => {
  if (n) n.focus({ preventScroll: true });
};
const isOff = (b) => b.getAttribute('aria-disabled') === 'true';

function create({ board, card, lines, search = () => [], web = false, actions }) {
  const phone = matchMedia(PHONE);
  let view = null;
  let busy = false;
  let hovered = null;
  let played = false;

  /* --- Aufbau --- */
  const body = el('div', 'card__body', card);
  const eco = el('p', 'card__eco', body);
  const name = el('h2', 'card__name', body);
  const moves = el('div', 'card__moves', body);
  name.setAttribute('aria-live', 'polite');
  name.setAttribute('aria-atomic', 'true');
  moves.setAttribute('role', 'toolbar');
  moves.setAttribute('aria-label', 'Moves');
  const verdict = el('p', 'verdict', body);
  verdict.setAttribute('aria-live', 'polite');
  verdict.setAttribute('aria-atomic', 'true');
  const seal = el('span', 'verdict__badge', verdict);
  const verb = el('span', 'verdict__word', verdict);
  const better = el('button', 'verdict__best', verdict);
  const worth = el('span', 'verdict__value', verdict);
  // Der gespielte Zug, nur für Vorleseprogramme
  const spoken = el('p', 'said', card);
  spoken.setAttribute('aria-live', 'polite');
  better.type = 'button';
  const instead = el('span', '', better);
  better.addEventListener('click', () => {
    if (!busy) actions.better();
  });
  const rule = el('hr', 'card__rule', body);
  const list = el('ol', 'card__routes', body);
  const cell = (b) => {
    const m = el('span', 'route__move', b);
    return { san: el('span', 'route__san', m), mark: el('span', 'route__mark', m) };
  };
  const rows = Array.from({ length: ROWS }, (_, i) => {
    const li = el('li', '', list);
    const b = el('button', `route${i ? '' : ' route--first'}`, li);
    b.type = 'button';
    li.hidden = true;
    const r = {
      li,
      b,
      aria: '',
      ...cell(b),
      name: el('span', 'route__name', b),
      bar: el('span', 'route__bar', b),
    };
    b.addEventListener('click', () => {
      if (busy) return;
      played = true;
      actions.play(i);
    });
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') actions.hover(i);
    });
    b.addEventListener('pointerleave', () => actions.hover(null));
    b.addEventListener('focus', () => {
      if (b.matches(':focus-visible')) actions.hover(i);
    });
    b.addEventListener('blur', () => actions.hover(null));
    return r;
  });
  const curve = el('div', 'curve', body);
  const note = el('p', 'card__note', body);
  const stops = el('ol', 'stops', body);
  const scrim = el('div', 'scrim', card);
  scrim.hidden = true;

  const tools = el('div', 'tools', card);
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Actions');
  const button = (icon, aria, title, run, parent = tools) => {
    const b = el('button', 'icon-btn', parent);
    b.type = 'button';
    b.innerHTML = svg(icon);
    label(b, aria, title);
    b.addEventListener('click', (e) => {
      if (!isOff(b)) run(e);
    });
    return b;
  };
  const act = (f) => () => {
    if (!busy) f();
  };
  const backBtn = button(
    'back',
    'Take back one move (Backspace)',
    'Take back',
    act(() => actions.back()),
  );
  const nextBtn = button(
    'forward',
    'Step forward one move (full stop)',
    'Forward',
    act(() => actions.forward()),
  );
  const randomBtn = button(
    'random',
    'Play a random route',
    'Random route',
    act(() => actions.random()),
  );
  button('flip', 'Turn the board around', 'Turn board', () => actions.flip());
  const resetBtn = button(
    'reset',
    'New: back to the starting position',
    'New',
    act(() => actions.reset()),
  );
  const menuBtn = button('openings', 'Openings', 'Openings', (e) => toggle(menu, e));
  const foeBtn = button(
    'foe',
    'Opponent',
    'Opponent',
    act(() => actions.foe()),
  );
  const rateBtn = button('rate', 'Rate the moves', 'Rate moves', () => actions.engine());
  const cardBtn = button(
    'postcard',
    'Make a postcard',
    'Postcard',
    act(() => actions.postcard()),
  );
  const infoBtn = button('info', 'About', 'About', () => toggle(info));

  /* «Zurück», «Vor», «Zufallsweg», «Gegner» und «Bewertung» klickt man gern mehrmals am selben Ort, die Karte ändert dabei aber ihre Höhe.
     Solange die Maus bleibt, schrumpft die Karte darum nicht, und ein Klick an derselben Stelle meint denselben Knopf.
     Mit dem Finger gilt das kurze Zeit nach dem letzten Zug. */
  let rep = null;
  let held = false;
  const often = [backBtn, nextBtn, randomBtn, foeBtn, rateBtn];
  const hovers = matchMedia('(hover:hover)');
  const hold = () => {
    if (held) card.style.minHeight = `${card.offsetHeight}px`;
  };
  const release = () => {
    if (held) {
      held = false;
      card.style.minHeight = '';
      overflow();
    }
  };
  const near = (e, r) => Math.hypot(e.clientX - rep.x, e.clientY - rep.y) < r;
  // Auf document und vor dem Doppelklickschutz von main.js: Wächst die Karte, läge sonst ein Weg unter der Maus und schluckte den Klick
  document.addEventListener(
    'click',
    (e) => {
      if (!e.detail || !card.contains(e.target)) return; // 0: Tastatur
      const b = e.target.closest('.icon-btn');
      if (
        rep &&
        b !== rep.b &&
        (hovers.matches ? near(e, 5) : near(e, 16) && e.timeStamp - rep.t < 2500)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        rep.t = e.timeStamp;
        if (!isOff(rep.b)) rep.b.click();
        return;
      }
      rep = often.includes(b) ? { b, x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
      if (rep && (hovers.matches || phone.matches)) {
        held = true;
        hold();
      }
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (rep && !tools.contains(e.target) && !near(e, 16)) rep = null;
    },
    true,
  );
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || (!rep && !held)) return;
    if (rep && !near(e, 5)) rep = null;
    if (held && !rep && !tools.contains(e.target)) release();
  });

  /* --- Kompass --- */
  const compass = el('button', '', board);
  compass.id = 'compass';
  compass.type = 'button';
  label(compass, 'Compass. View from the white side', 'View from White');
  compass.innerHTML =
    '<svg viewBox="0 0 56 56" aria-hidden="true" focusable="false"><circle class="rim" cx="28" cy="28" r="27.5"/><g><path class="dark" d="M28 14 31.25 28h-6.5z"/><path class="light" d="M28 42 31.25 28h-6.5z"/></g><text>1</text><text>a</text><text>8</text><text>h</text></svg>';
  const needle = compass.querySelector('g');
  const letters = [...compass.querySelectorAll('text')]; // im Uhrzeigersinn ab unten
  compass.addEventListener('click', () => actions.white());
  let shown = null;
  function turn(a) {
    if (shown !== null && Math.abs(a - shown) < 0.002) return;
    shown = a;
    needle.setAttribute('transform', `rotate(${((a * 180) / Math.PI).toFixed(2)} 28 28)`);
    letters.forEach((t, i) => {
      const w = a + (i * Math.PI) / 2;
      t.setAttribute('x', (28 - Math.sin(w) * 20.5).toFixed(2));
      t.setAttribute('y', (28 + Math.cos(w) * 20.5 + 3.4).toFixed(2));
    });
  }
  turn(0);

  /* --- Eröffnungsmenü: Suchfeld mit Trefferliste (Combobox), und Info --- */
  const sheet = (cls, btn, aria) => {
    const node = el('div', cls, card);
    node.id = cls;
    node.hidden = true;
    node.tabIndex = -1;
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', aria);
    attr(btn, 'aria-haspopup', 'dialog');
    attr(btn, 'aria-expanded', 'false');
    attr(btn, 'aria-controls', cls);
    return { btn, node };
  };
  const menu = sheet('menu', menuBtn, 'Openings');
  const info = sheet('info', infoBtn, 'About');
  let open = null;
  let finger = false;
  const field = el('input', 'menu__field', menu.node);
  const found = el('div', 'menu__list', menu.node);
  const none = el('p', 'menu__none', menu.node);
  field.type = 'text';
  field.placeholder = ASK;
  found.id = 'menu-list';
  found.setAttribute('role', 'listbox');
  found.setAttribute('aria-label', 'Openings');
  none.setAttribute('role', 'status');
  for (const [k, v] of Object.entries({
    role: 'combobox',
    'aria-label': ASK,
    'aria-autocomplete': 'list',
    'aria-controls': found.id,
    'aria-expanded': 'true',
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: 'go',
  })) {
    field.setAttribute(k, v);
  }

  // Vergleich ohne Akzente, Apostrophe und Grossschreibung
  const plain = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f'\u2019]/g, '')
      .toLowerCase();
  // Gesuchte Buchstaben hervorheben: an Wortanfängen, sonst die erste Fundstelle
  function marked(n, s, words) {
    let key = '';
    const pos = [];
    const on = [];
    [...s].forEach((c, i) => {
      for (const p of plain(c)) {
        key += p;
        pos.push(i);
      }
    });
    const paint = (k, w) => {
      for (let i = pos[k]; i <= pos[k + w.length - 1]; i++) on[i] = true;
    }; // samt Apostroph dazwischen: «queens» trifft «Queen's»
    for (const w of words) {
      let hit = false;
      for (let k = key.indexOf(w); k >= 0; k = key.indexOf(w, k + 1)) {
        if (!k || /[^a-z0-9]/.test(key[k - 1])) {
          hit = true;
          paint(k, w);
        }
      }
      const k = hit ? -1 : key.indexOf(w);
      if (k >= 0 && w.length > 1) paint(k, w);
    }
    let m = null;
    let was = null;
    [...s].forEach((c, i) => {
      if (!m || !!on[i] !== was) {
        was = !!on[i];
        m = was ? el('mark', '', n) : n.appendChild(document.createTextNode(''));
      }
      m.textContent += c;
    });
  }

  const home = lines.map((l, i) => ({ name: l.name, run: () => actions.line(i) }));
  let hits = home;
  let options = [];
  let at = -1;
  let typed = '';
  function fill(q) {
    const words = plain(q)
      .split(/[\s,:;.()]+/)
      .filter(Boolean);
    hits = q
      ? search(q).map((h) => ({ eco: h.eco, name: h.name, run: () => actions.open(h.moves) }))
      : home;
    found.textContent = '';
    found.scrollTop = 0;
    options = hits.map((h, i) => {
      const o = el('div', 'menu__item', found);
      o.id = `menu-${i}`;
      o.setAttribute('role', 'option');
      marked(el('span', 'menu__name', o), h.name, words);
      if (h.eco) marked(el('span', 'menu__eco', o), h.eco, words);
      return o;
    });
    found.hidden = !hits.length;
    attr(field, 'aria-expanded', !!hits.length);
    text(none, q && !hits.length && !GAME.test(q) ? 'Nothing found' : '');
    none.hidden = !none.textContent;
    pick(q && hits.length && !GAME.test(q) ? 0 : -1);
  } // der erste Treffer gilt für Enter, ausser es ist eine Zugfolge
  function pick(i, roll) {
    at = i;
    options.forEach((o, k) => o.setAttribute('aria-selected', k === i));
    attr(field, 'aria-activedescendant', i < 0 ? null : options[i].id);
    if (!roll || i < 0) return; // nur die Liste rollen, nie die Seite dahinter
    const o = options[i].getBoundingClientRect();
    const l = found.getBoundingClientRect();
    if (o.top < l.top) found.scrollTop -= o.top - l.top + 4;
    else if (o.bottom > l.bottom) found.scrollTop += o.bottom - l.bottom + 4;
  }
  function choose(i) {
    const h = hits[i];
    if (!h) return;
    shut(true);
    if (!busy) h.run();
  }
  // Enter: der gewählte Treffer, sonst eine Partie, sonst der erste Treffer
  function enter() {
    const q = field.value.trim();
    if (at >= 0) return choose(at);
    if (!q) return;
    if (actions.paste(q)) return shut(true);
    if (hits.length) return choose(0);
    text(none, 'Nothing found');
    none.hidden = false;
  }
  field.addEventListener('input', () => {
    const q = field.value.trim();
    const more = q.length - typed.length;
    typed = q;
    if (more > 9 && GAME.test(q) && actions.paste(q)) return shut(true); // manche Handytastaturen fügen ein, ohne es zu sagen
    fill(q);
  });
  field.addEventListener('paste', (e) => {
    const t = e.clipboardData && e.clipboardData.getData('text');
    if (t && actions.paste(t)) {
      e.preventDefault();
      shut(true);
    }
  });
  field.addEventListener('focus', () => room(true));
  found.addEventListener('mousedown', (e) => e.preventDefault()); // der Fokus bleibt im Feld, die Handytastatur stehen
  found.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const i = options.indexOf(e.target.closest('.menu__item'));
    if (i >= 0 && i !== at) pick(i);
  });
  found.addEventListener('click', (e) => choose(options.indexOf(e.target.closest('.menu__item'))));

  // Am Handy ist das Menü ein Blatt von unten. Sucht man, steigt es bis oben und endet über der Tastatur.
  // visualViewport kennt den Teil des Fensters, den die Tastatur freilässt
  const seen = window.visualViewport;
  function room(tall) {
    if (tall) menu.node.classList.add('is-tall');
    if (open !== menu) return;
    menu.node.style.setProperty('--seen', `${Math.round(seen ? seen.height : innerHeight)}px`);
    menu.node.style.setProperty('--from', `${Math.round(seen ? seen.offsetTop : 0)}px`);
  }
  if (seen) for (const n of ['resize', 'scroll']) seen.addEventListener(n, () => room());

  /* Info: Text, Quelle und der Ton */
  el('p', 'info__text', info.node).textContent = ABOUT;
  const foot = el('div', 'info__foot', info.node);
  const source = el('a', 'info__link', foot);
  source.href = SOURCE;
  source.target = '_blank';
  source.rel = 'noopener';
  source.textContent = 'Source code';
  const soundBtn = button('sound', 'Sound', 'Sound', () => actions.sound(), foot);

  function shut(back) {
    if (!open) return;
    const p = open;
    open = null;
    if (back) focus(p.btn);
    p.node.hidden = scrim.hidden = true;
    p.btn.setAttribute('aria-expanded', 'false');
  }
  function toggle(p, e) {
    if (open === p) return shut(true);
    shut(false);
    open = p;
    p.node.hidden = scrim.hidden = false;
    p.btn.setAttribute('aria-expanded', 'true');
    if (p === info) return focus(p.node);
    menu.node.classList.remove('is-tall');
    field.value = typed = '';
    fill('');
    room();
    // Ein Finger soll zuerst die Liste sehen, nicht die Tastatur
    focus(e.detail && (finger || phone.matches) ? p.node : field);
  }

  // Klick daneben schliesst. Trifft er das Brett, bleibt es bei diesem einen Zweck.
  document.addEventListener(
    'pointerdown',
    (e) => {
      finger = e.pointerType === 'touch';
      if (!open || open.node.contains(e.target) || open.btn.contains(e.target)) return;
      shut(false);
      if (e.target.closest && e.target.closest('#stage')) e.stopPropagation();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!open || e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        return shut(true);
      }
      if (open !== menu) return;
      if (e.key === 'Tab') return shut(true); // Tab läuft vom Auslöser aus weiter
      if (e.ctrlKey || e.metaKey || e.altKey || open.btn.contains(e.target)) return;
      const n = hits.length;
      const free = !field.value;
      const to = {
        ArrowDown: (at + 1) % n,
        ArrowUp: (at < 0 ? n : at + n - 1) % n,
        PageDown: Math.min(n - 1, at + 6),
        PageUp: Math.max(0, at - 6),
        Home: free ? 0 : null,
        End: free ? n - 1 : null,
      }[e.key];
      if (e.key === 'Enter') enter();
      else if (to != null) {
        if (n) pick(to, true);
      } else {
        if (e.key.length === 1 && e.target !== field) focus(field);
        return;
      } // losschreiben geht von überall im Blatt
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  info.node.addEventListener('focusout', (e) => {
    const to = e.relatedTarget;
    if (open === info && to && !info.node.contains(to) && to !== infoBtn) shut(false);
  });
  document.addEventListener('focusin', (e) => {
    const to = e.target;
    if (open === info && !info.node.contains(to) && !infoBtn.contains(to)) shut(false);
  });

  /* --- Postkarte --- */
  const dlg = el('dialog', 'postcard', document.body);
  const Card = Postcard;
  dlg.setAttribute('aria-label', 'Postcard');
  const img = el('img', 'postcard__img', dlg);
  const dTools = el('div', 'postcard__tools', dlg);
  img.width = 1200;
  img.height = 1500;
  // Jede Aktion läuft ohne Umweg im Klick, Safari verlangt die Nutzergeste. Gelungen: kurz ein Häkchen. null: abgebrochen, nichts melden
  const jobs = [];
  let since = 0;
  function job(icon, aria, done, failed, run) {
    const j = {
      face(s) {
        clearTimeout(j.timer);
        b.classList.toggle('is-done', s === 'done');
        b.classList.toggle('is-failed', s === 'failed');
        b.innerHTML = svg(s === 'done' ? 'done' : icon);
        label(
          b,
          s === 'done' ? done : s === 'failed' ? failed : aria,
          s === 'failed' ? null : aria,
        );
      },
    };
    const b = (j.b = button(
      icon,
      aria,
      aria,
      () => {
        let p;
        try {
          p = Promise.resolve(run());
        } catch (e) {
          p = Promise.resolve(false);
        }
        p.catch(() => false).then((ok) => {
          if (!dlg.open || ok === null) return;
          j.face('');
          if (!ok) void b.offsetWidth;
          j.face(ok ? 'done' : 'failed');
          if (ok) j.timer = setTimeout(() => j.face(''), 1800);
        });
      },
      dTools,
    ));
    b.setAttribute('aria-live', 'polite');
    jobs.push(j);
    return b;
  }
  const copyBtn = job(
    'copy',
    'Copy image',
    'Copied',
    'Copy failed. Right-click or long-press the image to save it',
    () => Promise.resolve(actions.copy()).then((ok) => ok || Card.byHand(img)),
  );
  job('save', 'Save image', 'Saved', 'Could not save', () => Card.save(actions.picture()));
  const linkBtn = job('link', 'Copy link', 'Copied', 'Copy failed', () =>
    Card.copyText(actions.link(), dlg),
  );
  linkBtn.hidden = !web;
  const pgnBtn = job('pgn', 'Copy game as PGN', 'Copied', 'Copy failed', () =>
    Card.copyText(actions.pgn(), dlg),
  );
  const shareBtn = job('share', 'Share', 'Shared', 'Could not share', () =>
    Card.share(actions.picture()),
  );
  button('close', 'Close', 'Close', () => dlg.close(), dTools);
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg && e.detail < 2 && e.timeStamp - since > 400) dlg.close();
  }); // der zweite Klick eines Doppelklicks schliesst nicht gleich wieder
  dlg.addEventListener('close', () => {
    jobs.forEach((j) => j.face(''));
    img.removeAttribute('src');
    focus(cardBtn);
  });
  function postcard(canvas, alt) {
    shut(false);
    img.alt = alt || 'Postcard';
    img.src = Card.url(canvas);
    pgnBtn.hidden = !view || !(view.line || []).length;
    shareBtn.hidden = !Card.canShare(canvas);
    if (!dlg.open) dlg.showModal();
    since = performance.now();
    focus(copyBtn);
  }

  /* --- Bewertungskurve: Gewinnchance von Weiss über die ganze Folge. Klick, Ziehen und Pfeiltasten springen --- */
  const TALL = 56;
  let want = null;
  let mine = false;
  let grip = null; // want: gewünschter Halbzug, solange das Brett noch unterwegs ist
  curve.tabIndex = 0;
  curve.hidden = true;
  curve.setAttribute('role', 'slider');
  curve.setAttribute('aria-label', 'Position in the game');
  curve.setAttribute('aria-valuemin', '0');
  curve.innerHTML = `<svg height="${TALL}" aria-hidden="true" focusable="false">${[
    'mid',
    'ahead',
    'line',
    'inaccuracy',
    'mistake',
    'blunder',
    'aim',
    'now',
  ]
    .map((k) => `<path class="curve__${k}"/>`)
    .join('')}<circle class="curve__dot" r="4.25"/></svg>`;
  const part = Object.fromEntries(
    [...curve.querySelectorAll('path')].map((p) => [p.getAttribute('class').slice(7), p]),
  );
  const dot = curve.querySelector('circle');
  const chance = (r, i) => Engine.win(r.score.mate === 0 ? { mate: i % 2 ? -1 : 1 } : r.score); // Matt auf dem Brett: gewonnen hat, wer zuletzt zog
  function drawCurve(v) {
    const all = (v.engine && v.ratings) || [];
    const n = (v.line || []).length;
    const on = n >= CURVE && all.length > 0 && (!v.routes.length || mine);
    curve.hidden = !on;
    if (!on) return;
    const w = curve.clientWidth;
    const x = (p) => +((p / n) * w).toFixed(1);
    const y = (q) => +(TALL - 3 - ((TALL - 6) * q) / 100).toFixed(1);
    const now = want == null ? v.ply : want;
    const d = { line: '', ahead: '', inaccuracy: '', mistake: '', blunder: '' };
    let last = null;
    let high = y(50);
    // Lücken bleiben offen; ein einzelner Wert dazwischen wird durch das runde Ende zum Punkt
    all.forEach((r, i) => {
      if (!r) {
        last = null;
        return;
      }
      const p = i + 1;
      const Y = y(chance(r, i));
      const here = `${x(p)} ${Y}`;
      const k = p <= now ? 'line' : 'ahead';
      d[k] += last && p !== now + 1 ? `L${here}` : last ? `M${last}L${here}` : `M${here}h0`;
      last = here;
      if (d[r.grade] != null) d[r.grade] += `M${here}h0`;
      if (p === now) high = Y;
    });
    attr(part.mid, 'd', `M0 ${y(50)}H${w}`);
    for (const k in d) attr(part[k], 'd', d[k]);
    attr(part.now, 'd', `M${x(now)} 0V${TALL}`);
    attr(dot, 'cx', x(now));
    attr(dot, 'cy', high);
    dot.classList.toggle('is-open', !!now && !all[now - 1]);
    curve.classList.toggle('is-dense', w / n < 2.5);
    const r = all[now - 1];
    attr(curve, 'aria-valuemax', n);
    attr(curve, 'aria-valuenow', now);
    attr(
      curve,
      'aria-valuetext',
      now
        ? [said(v.line, now - 1), r && word(r.grade), r && value(r.score)]
            .filter(Boolean)
            .join(', ')
        : 'Starting position',
    );
  }
  // Die Marke folgt sofort, das Brett kommt nach. Ist es noch unterwegs, zählt am Schluss nur der letzte Wunsch
  function seek(p) {
    want = Math.max(0, Math.min(view.line.length, p));
    mine = true;
    drawCurve(view);
    go();
  }
  function go() {
    if (want == null || busy) return;
    if (want === view.ply) {
      want = null;
      return;
    }
    Promise.resolve(actions.jump(want, !!grip)).then((ok) => {
      if (ok === false && !busy) {
        want = null;
        drawCurve(view);
      }
    });
  }
  const under = (e) => {
    const b = curve.getBoundingClientRect();
    return Math.round(((e.clientX - b.left) / b.width) * view.line.length);
  };
  curve.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    grip = { x: e.clientX, on: e.pointerType !== 'touch' };
    try {
      curve.setPointerCapture(e.pointerId);
    } catch {}
    if (grip.on) seek(under(e));
  });
  curve.addEventListener('pointermove', (e) => {
    if (grip && (grip.on = grip.on || Math.abs(e.clientX - grip.x) > 4)) {
      const p = under(e);
      if (p !== (want == null ? view.ply : want)) seek(p);
    } else if (!grip && e.pointerType !== 'touch') {
      const n = view.line.length;
      attr(
        part.aim,
        'd',
        `M${((Math.max(0, Math.min(n, under(e))) / n) * curve.clientWidth).toFixed(1)} 0V${TALL}`,
      );
    }
  });
  curve.addEventListener('pointerleave', () => attr(part.aim, 'd', null));
  curve.addEventListener('pointerup', (e) => {
    if (!grip) return;
    const p = under(e);
    grip = null;
    seek(p);
  }); // mit dem Finger zählt erst das Loslassen: senkrecht rollt die Seite
  curve.addEventListener('pointercancel', () => {
    grip = null;
  });
  curve.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const p = want == null ? view.ply : want;
    const n = view.line.length;
    const to = {
      ArrowLeft: p - 1,
      ArrowDown: p - 1,
      ArrowRight: p + 1,
      ArrowUp: p + 1,
      PageDown: p - 10,
      PageUp: p + 10,
      Home: 0,
      End: n,
    }[e.key];
    if (to == null) return;
    e.preventDefault();
    seek(to);
  });
  // Wer die Kurve benutzt, behält sie, auch über Stellungen mit Wegen. Jede andere Eingabe gibt sie beim nächsten Zeichnen frei
  for (const n of ['pointerdown', 'keydown']) {
    document.addEventListener(
      n,
      (e) => {
        if (e.key !== 'Tab' && !curve.contains(e.target)) mine = false;
      },
      true,
    );
  }

  /* --- Karte zeichnen --- */
  // Zugfolge: ein Knopf je Halbzug, auch für die Züge nach der Stellung auf dem Brett. Höchstens zwei Zeilen: passt nicht
  // alles hinein, zeigt sie ein Fenster um den Zug «look» (sonst der aktuelle), und «…» am Rand blättert.
  // Eine Tab-Station für alle, Pfeiltasten gehen von Zug zu Zug
  const plies = [];
  let from = 0;
  let end = 0;
  let look = 0;
  let fitted = 0;
  const more = (aria, run) => {
    const b = el('button', 'ply ply--more', moves);
    b.type = 'button';
    b.tabIndex = -1;
    b.hidden = true;
    label(b, aria);
    b.addEventListener('click', () => walk(run()));
    return b;
  };
  const earlier = more('Earlier moves', () => from - 6);
  const later = more('Later moves', () => end + 5);
  function ply(i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ply';
    if (i) later.before(' ');
    later.before(b);
    const no = i % 2 ? null : el('span', 'ply__no', b);
    const p = { b, san: el('span', 'ply__san', b), mark: el('span', 'ply__mark', b) };
    if (no) no.textContent = `${i / 2 + 1}.\u00a0`;
    b.addEventListener('click', (e) => {
      if (!busy && e.detail < 2) actions.jump(i + 1);
    }); // nie der zweite Klick eines Doppelklicks
    return p;
  }
  function walk(i) {
    look = Math.max(0, Math.min(i, plies.length - 1));
    reach();
    fit(true);
    focus(plies[look].b);
  }
  const reach = () =>
    plies.forEach((p, i) => {
      p.b.tabIndex = i === look ? 0 : -1;
    });
  moves.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const at = plies.findIndex((p) => p.b === e.target);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: plies.length - 1 }[e.key];
    if (to != null) {
      e.preventDefault();
      walk(to);
    }
  });

  // Offene Bewertungen zählen beim Messen, als stünde schon «??» da: kommt das Urteil später, verschiebt sich nichts.
  // Das Fenster selbst rechnet jeden Zug fett: so bleibt es beim Springen stehen, egal welcher gerade gilt.
  // Den Umbruch rechnet fits() selbst, denn jeder Versuch im DOM kostete einen Umbruch des Browsers. Jede Beschriftung
  // wird nur einmal gemessen, und nur was in zwei Zeilen Platz haben könnte: lange Partien brauchen nicht mehr Zeit als kurze
  const widths = new Map();
  let lit = [0, 0];
  let gap = 0;
  let high = 0;
  const tag = (p) => p.b.textContent + (p.b.classList.contains('is-open') ? '??' : '');
  function measure(list) {
    const fresh = list.filter((p) => !widths.has(tag(p)));
    if (!fresh.length) return;
    for (const p of fresh) {
      p.b.hidden = false;
      p.b.classList.add('is-measured');
    }
    for (const p of fresh) widths.set(tag(p), p.b.getBoundingClientRect().width);
    for (const p of fresh) p.b.classList.remove('is-measured');
  }
  function fit(force) {
    const n = plies.length;
    const w = moves.clientWidth;
    if (!n || !w) return;
    const c = getComputedStyle(moves);
    const g = parseFloat(c.columnGap) || 0;
    const h = parseFloat(c.lineHeight);
    const same = w === fitted && g === gap && h === high;
    if (same && !force) return;
    if (!same) {
      widths.clear();
      fitted = w;
      gap = g;
      high = h;
    }
    if (!widths.has('')) {
      earlier.hidden = false;
      widths.set('', earlier.getBoundingClientRect().width);
    }
    const far = Math.ceil(w / 14);
    const A = Math.max(0, look - far);
    const B = Math.min(n, look + far);
    const zone = plies.slice(A, B);
    const dots = widths.get('');
    for (let i = lit[0]; i < Math.min(lit[1], n); i++) {
      if (i < A || i >= B) plies[i].b.hidden = true;
    }
    lit = [A, B];
    measure(zone);
    const W = zone.map((p) => widths.get(tag(p)));
    // Zeilen für die Züge a bis b samt «…» an den Rändern
    const lines = (a, b) => {
      let x = 0;
      let k = 1;
      const put = (q) => {
        if (x && x + gap + q > w + 0.05) {
          x = q;
          k++;
        } else x += (x ? gap : 0) + q;
      };
      if (a) put(dots);
      for (let i = a; i < b && k < 3; i++) put(W[i - A]);
      if (b < n) put(dots);
      return k;
    };
    const fits = (a, b) => lines(a, b) < 3;
    const least = (lo, hi, ok) => {
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (ok(m)) hi = m;
        else lo = m + 1;
      }
      return lo;
    };
    const last = end;
    if (!A && B === n && fits(0, n)) {
      from = 0;
      end = n;
    } else {
      const s = Math.max(0, look - (look % 2) - (look < from ? 2 : 0));
      const e = Math.min(n, look + (look < last ? 1 : 3));
      const lo = least(A, s, (a) => fits(a, e));
      const hi = B < n ? s : least(lo, s, (a) => fits(a, n));
      from = Math.max(lo, Math.min(from, hi));
      from += from % 2; // bei einem weissen Zug beginnen
      end =
        B === n && fits(from, n) ? n : least(Math.min(e, B - 1), B - 1, (b) => !fits(from, b + 1));
    }
    for (let i = A; i < B; i++) {
      const off = i < from || i >= end;
      if (plies[i].b.hidden !== off) plies[i].b.hidden = off;
    }
    earlier.hidden = !from;
    later.hidden = end >= n;
    moves.style.minHeight = `${lines(from, end) * high}px`;
  }
  const overflow = () =>
    card.classList.toggle(
      'card--scroll',
      !phone.matches && body.scrollHeight > body.clientHeight + 1,
    );

  function drawRoutes(routes) {
    const n = Math.min(routes.length, phone.matches ? ROWS_PHONE : ROWS);
    const top = routes.reduce((m, r) => Math.max(m, r.weight), 1);
    rows.forEach((r, i) => {
      const w = i < n ? routes[i] : null;
      r.li.hidden = !w;
      if (!w) return;
      text(r.san, w.san);
      text(r.name, w.label || '');
      r.aria = `Play ${w.san}, ${w.name || w.label || ''}${i ? '' : ', recommended'}`;
      attr(r.b, 'title', w.name || w.label || w.san);
      r.bar.style.transform = `scaleX(${Math.max(0.04, Math.pow(Math.max(0, w.weight) / top, 0.7)).toFixed(4)})`;
    }); // leicht gestaucht: kleine Wege bleiben sichtbar
    list.hidden = !n;
    return n;
  }

  function drawStops(all) {
    while (stops.children.length > all.length) stops.lastChild.remove();
    while (stops.children.length < all.length) {
      const b = el('button', 'stop', el('li', '', stops));
      const i = stops.children.length - 1;
      b.type = 'button';
      b.addEventListener('click', () => {
        if (!busy && view.stops[i]) actions.jump(view.stops[i].ply);
      });
    }
    const now = all.findIndex((s) => s.current);
    all.forEach((s, i) => {
      const b = stops.children[i].firstChild;
      b.classList.toggle('is-current', i === now);
      b.classList.toggle('is-ahead', i > now);
      attr(b, 'aria-current', i === now ? 'step' : null);
      label(b, `Go to ${s.name}${s.eco ? `, ${s.eco}` : ''}`, s.name);
    });
    // Mehr Halte, als bei 24 px in eine Zeile passen: gleich lange Zeilen statt eines einzelnen Punkts am Schluss
    const most = Math.max(1, Math.floor((rule.offsetWidth + 8) / 24));
    const lines = Math.ceil(all.length / most) || 1;
    stops.style.setProperty('--n', Math.ceil(all.length / lines) || 1);
    stops.classList.toggle('stops--many', lines > 1);
    stops.hidden = !all.length;
  }

  function drawMoves(v) {
    const line = v.line || [];
    while (plies.length > line.length) {
      const p = plies.pop();
      if (p.b.previousSibling.nodeType === 3) p.b.previousSibling.remove();
      p.b.remove();
    }
    while (plies.length < line.length) {
      const p = ply(plies.length);
      p.b.hidden = true;
      plies.push(p);
    }
    plies.forEach((p, i) => {
      text(p.san, line[i]);
      p.b.classList.toggle('is-current', i === v.ply - 1);
      p.b.classList.toggle('is-ahead', i >= v.ply);
      attr(p.b, 'aria-current', i === v.ply - 1 ? 'step' : null);
    });
    look = Math.max(0, v.ply - 1);
    reach();
    moves.hidden = !line.length;
  }

  // Alles, was von der Bewertung abhängt. Kommt sie später, ändert sich nur das: kein Umbruch, keine andere Höhe
  function drawRatings(v) {
    const on = !!v.engine;
    const all = (on && v.ratings) || [];
    const grades = (on && v.grades) || [];
    plies.forEach((p, i) => {
      const r = all[i];
      const g = r && r.grade;
      text(p.mark, sign(g));
      p.b.classList.toggle('is-open', on && !r);
      attr(p.b, 'aria-label', `Go to ${said(v.line, i)}${also(g)}`);
      attr(
        p.b,
        'title',
        g
          ? [word(g), value(r.score), r.best && `Best: ${r.best}`].filter(Boolean).join(', ')
          : null,
      );
    });
    rows.forEach((r, i) => {
      const g = r.li.hidden ? null : grades[i];
      text(r.mark, sign(g));
      attr(r.b, 'aria-label', r.aria + also(g));
    });
    const r = all[v.ply - 1];
    const g = r ? r.grade : 'open';
    verdict.hidden = !on || !v.ply;
    if (verdict.dataset.grade !== g) {
      verdict.dataset.grade = g;
      seal.innerHTML = badge(g);
    }
    text(verb, word(g));
    text(worth, r ? value(r.score) : '');
    const best = r && r.best && sign(g) ? r.best : '';
    text(instead, best && `Best: ${best}`);
    attr(better, 'title', best ? `Play ${best} instead` : null);
    better.hidden = !best;
    drawCurve(v);
    drawFoe(v);
    if (soundBtn.getAttribute('aria-pressed') !== String(!!v.sound)) {
      attr(soundBtn, 'aria-pressed', !!v.sound);
      soundBtn.innerHTML = svg(v.sound ? 'sound' : 'mute');
    }
    if (rateBtn.getAttribute('aria-pressed') !== String(on)) {
      attr(rateBtn, 'aria-pressed', on);
      rateBtn.innerHTML = svg(on ? 'rate' : 'unrated');
      return true;
    }
  }
  function drawFoe(v) {
    const n = v.foe || 0;
    foeBtn.classList.toggle('is-on', n > 0);
    foeBtn.classList.toggle('is-thinking', !!v.thinking);
    attr(foeBtn, 'aria-busy', v.thinking ? 'true' : null);
    foeBtn.querySelectorAll('.dot').forEach((d, i) => d.classList.toggle('is-on', i < n));
    label(
      foeBtn,
      `Opponent: ${n ? `level ${n} of 3, plays ${v.side === 'b' ? 'White' : 'Black'}` : 'off'}`,
      'Opponent',
    );
  }
  function rate(v) {
    view = v;
    if (drawRatings(v)) {
      fit(true);
      hold();
      overflow();
    }
  }

  function render(v) {
    text(spoken, v.ply ? said(v.line, v.ply - 1) : '');
    const at = document.activeElement;
    const onBest = at === better;
    const onCurve = at === curve;
    const onPly = moves.contains(at);
    const onRoute = rows.findIndex((r) => r.b === at);
    const onStop = [...stops.children].findIndex((li) => li.firstChild === at);
    view = v;
    if (want != null) want = Math.min(want, (v.line || []).length);
    name.style.minHeight = mine ? `${name.offsetHeight}px` : ''; // beim Ziehen rutscht die Kurve nicht unter der Maus weg
    // Am Handy rollt die Seite: Der wiederholt getippte Knopf bleibt unter dem Finger, die Seite rückt um die neue Höhe nach
    if (phone.matches && held && !rep) release();
    const pin = phone.matches && rep ? rep.b.getBoundingClientRect().top : null;
    text(eco, v.eco || '');
    eco.hidden = !v.eco;
    text(name, v.name.replace(/\.\. /g, '..\u00a0'));
    name.classList.toggle('is-soft', !!v.soft);
    const n = drawRoutes(v.routes);
    drawMoves(v);
    drawRatings(v);
    fit(true);
    text(note, v.note || '');
    note.hidden = !v.note;
    drawStops(v.stops);
    attr(backBtn, 'aria-disabled', v.canBack ? null : 'true');
    attr(nextBtn, 'aria-disabled', v.canForward ? null : 'true');
    attr(randomBtn, 'aria-disabled', v.over ? 'true' : null);
    attr(resetBtn, 'aria-disabled', v.canBack || plies.length ? null : 'true');
    mark(null);
    hold();
    overflow();
    if (pin !== null) scrollBy(0, rep.b.getBoundingClientRect().top - pin);
    // Fokus halten: nach einem gespielten Weg auf die neue Empfehlung, sonst auf die nächste vorhandene Stelle
    if (onRoute >= 0) focus(!n ? backBtn : rows[played ? 0 : Math.min(onRoute, n - 1)].b);
    else if (onPly) focus(plies.length ? plies[look].b : backBtn);
    else if (onStop >= 0 && document.activeElement !== at) {
      const k = Math.min(onStop, v.stops.length - 1);
      focus(k < 0 ? backBtn : stops.children[k].firstChild);
    } else if ((onBest && better.hidden) || (onCurve && curve.hidden)) {
      focus(plies.length ? plies[look].b : backBtn);
    }
    if (!busy) played = false;
    if (want != null) queueMicrotask(go);
  } // erst nachdem main.js fertig gezeichnet hat

  function mark(i) {
    if (i === hovered) return;
    hovered = i;
    rows.forEach((r, k) => r.b.classList.toggle('is-hover', k === i));
  }

  const refit = () => {
    if (view) {
      fit();
      drawCurve(view);
      overflow();
    }
    room();
  };
  phone.addEventListener('change', () => {
    shut(false);
    release();
    if (view) render(view);
  });
  addEventListener('resize', refit);
  if (document.fonts) {
    const f = () => {
      if (view) {
        fitted = 0;
        fit(true);
        overflow();
      }
    };
    document.fonts.ready.then(f);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', f);
  }

  /* --- Masse für Kamera und Schilder. offset* statt Rechtecke: unabhängig von Übergängen --- */
  const box = (n) => {
    const b = board.getBoundingClientRect();
    return new DOMRect(b.left + n.offsetLeft, b.top + n.offsetTop, n.offsetWidth, n.offsetHeight);
  };
  const title = () => board.querySelector('#title');
  function insets() {
    const b = board.getBoundingClientRect();
    const t = title();
    const head = t ? t.offsetTop + t.offsetHeight : 0;
    if (phone.matches) {
      return {
        top: Math.round(Math.max(head, compass.offsetTop + compass.offsetHeight)),
        right: 10,
        bottom: Math.max(0, Math.round(b.bottom - card.getBoundingClientRect().top)) + 10,
        left: 10,
      };
    }
    return {
      top: Math.round(head + 8),
      right: Math.round(b.right - card.getBoundingClientRect().left) + GAP,
      bottom: GAP,
      left: GAP,
    };
  }
  function obstacles() {
    const t = title();
    return [card.getBoundingClientRect(), ...(t ? [box(t)] : []), box(compass)];
  }

  return {
    render,
    rate,
    compass: turn,
    hover: mark,
    busy: (b) => {
      busy = !!b;
      if (!b && rep) rep.t = performance.now();
    },
    insets,
    obstacles,
    postcard,
    closeAll() {
      shut(false);
      if (dlg.open) dlg.close();
    },
    isOpen: () => !!open || dlg.open,
  };
}

export const UI = { create };
