/* Postkarte: 1200 × 1500. Oben das Brett, unten Papier mit Name, Zugfolge und Stempel. */

const W = 1200;
const H = 1500;
const TOP = 1000;
const M = 76;
const MIN = 46;
const PAPER = '#f4ecdc';
const INK = '#1c1512';
const SOFT = '#6b5a4c';
const ROUTE = '#ff5b35';
const BG = '#120d09';
const SERIF = 'Newsreader, Georgia, "Times New Roman", serif';
const SANS = '"Instrument Sans", system-ui, sans-serif';
const nameFont = (px) => `italic 400 ${px}px ${SERIF}`;
const moveFont = (px) => `400 ${px}px ${SANS}`;
const STAMP = { x: 1022, y: 1342, r: 98, turn: -0.21 };

const cancel = (ms) => new Promise((r) => setTimeout(r, ms));
function fonts(name, moves, eco) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const l = (f, t) => document.fonts.load(f, t || 'a').catch(() => {});
  return Promise.race([
    Promise.all([
      l(nameFont(80), `${name}Arcline…`),
      l(moveFont(28), `${moves}…`),
      l(`600 56px ${SANS}`, eco),
    ]),
    cancel(1500),
  ]);
}

/* --- Satz: MIN ist die kleinste Schrift für den Namen --- */
const width = (g, s) => g.measureText(s).width;
// Von rechts kürzen, bis der Text samt … passt
function trim(g, s, max) {
  if (width(g, s) <= max) return s;
  let a = 0;
  let b = s.length;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    width(g, `${s.slice(0, m).replace(/[\s,:;.\-]+$/, '')}…`) <= max ? (a = m) : (b = m - 1);
  }
  return `${s.slice(0, a).replace(/[\s,:;.\-]+$/, '')}…`;
}
// Name auf höchstens zwei Zeilen: so gross wie möglich, Umbruch gern nach Doppelpunkt oder Komma
function setName(g, name, max) {
  const words = name.trim().split(/\s+/);
  const fits = (lines, from) => {
    for (let px = from; px >= MIN; px -= 2) {
      g.font = nameFont(px);
      if (lines.every((l) => width(g, l) <= max)) return px;
    }
    return 0;
  };
  const one = fits([name], 104);
  if (one >= 80 || (words.length < 2 && one)) return { px: one, lines: [name] };
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const px = fits(lines, 88);
    if (!px) continue;
    const end = words[i - 1];
    const [a, b] = lines.map((l) => width(g, l));
    const uneven = Math.abs(a - b) / Math.max(a, b);
    const score =
      px *
      (1 - 0.15 * uneven) *
      (/:$/.test(end)
        ? 1.35
        : /,$/.test(end)
          ? 1.2
          : /^(with|and|of|the|in|\.\.)$/i.test(end)
            ? 0.8
            : 1);
    if (!best || score > best.score) best = { score, px, lines };
  }
  if (best) return best;
  // Selbst klein zu lang: erste Zeile füllen, Rest kürzen
  g.font = nameFont(MIN);
  let i = 1;
  while (i < words.length && width(g, words.slice(0, i + 1).join(' ')) <= max) i++;
  return {
    px: MIN,
    lines: [words.slice(0, i).join(' '), words.slice(i).join(' ')]
      .filter(Boolean)
      .map((l) => trim(g, l, max)),
  };
}
// Ganze Züge («12. Nf3 Nc6») bleiben zusammen; passt es nicht in zwei Zeilen, fallen die ersten weg
function setMoves(g, moves, max) {
  const units = [];
  for (const t of moves.trim().split(/ +/)) {
    if (!t) continue;
    if (/^\d+\./.test(t) || !units.length) units.push(t);
    else units[units.length - 1] += `\u00a0${t}`;
  }
  const wrap = (list) => {
    const out = [];
    for (const u of list) {
      const l = out.length ? `${out[out.length - 1]}  ${u}` : u;
      if (out.length && width(g, l) <= max) out[out.length - 1] = l;
      else out.push(u);
    }
    return out;
  };
  let l = wrap(units);
  for (let i = 1; l.length > 2 && i < units.length; i++) {
    l = wrap([`…\u00a0${units[i]}`, ...units.slice(i + 1)]);
  }
  return l;
}

/* --- Stempel --- */
function rng(s) {
  let a = 2166136261;
  for (const c of s) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Stegstempel: zwei Ringe, Mittelsteg mit dem Code, darüber und darunter Schraffur. Die Farbe sitzt ungleich, wie von Hand gedrückt.
function stamp(eco) {
  const R = STAMP.r;
  const S = 2;
  const D = (R + 14) * 2;
  const c = document.createElement('canvas');
  c.width = c.height = D * S;
  const g = c.getContext('2d');
  const r = rng(eco);
  g.scale(S, S);
  g.translate(D / 2, D / 2);
  g.strokeStyle = g.fillStyle = INK;
  const ring = (q, w) => {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, q, 0, Math.PI * 2);
    g.stroke();
  };
  ring(R, 4);
  ring(R - 20, 2);
  // kurze Striche im Kranz
  g.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * (R - 14.5), Math.sin(a) * (R - 14.5));
    g.lineTo(Math.cos(a) * (R - 7), Math.sin(a) * (R - 7));
    g.stroke();
  }
  const q = R - 20;
  const bar = 31;
  g.save();
  g.beginPath();
  g.arc(0, 0, q - 5, 0, Math.PI * 2);
  g.clip();
  g.lineWidth = 2;
  for (let y = bar + 8; y < q; y += 8) {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(-q, s * y);
      g.lineTo(q, s * y);
      g.stroke();
    }
  }
  g.restore();
  const half = Math.sqrt(q * q - bar * bar);
  g.lineWidth = 3;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(-half, s * bar);
    g.lineTo(half, s * bar);
    g.stroke();
  }
  g.font = `600 54px ${SANS}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const ls = 3;
  const ws = [...eco].map((ch) => width(g, ch));
  const tw = ws.reduce((a, b) => a + b, 0) + ls * (ws.length - 1);
  const m = g.measureText(eco);
  const up = m.actualBoundingBoxAscent || 38;
  const dn = m.actualBoundingBoxDescent || 0;
  let x = -tw / 2;
  [...eco].forEach((ch, i) => {
    g.fillText(ch, x, (up - dn) / 2);
    x += ws[i] + ls;
  });
  // Abdruck: schwächere Seite und feine Lücken
  g.globalCompositeOperation = 'destination-out';
  const a = r() * Math.PI * 2;
  const l = g.createLinearGradient(
    Math.cos(a) * -R,
    Math.sin(a) * -R,
    Math.cos(a) * R,
    Math.sin(a) * R,
  );
  l.addColorStop(0, 'rgba(0,0,0,0)');
  l.addColorStop(0.55, 'rgba(0,0,0,.05)');
  l.addColorStop(1, 'rgba(0,0,0,.42)');
  g.fillStyle = l;
  g.fillRect(-D / 2, -D / 2, D, D);
  for (let i = 0; i < 1500; i++) {
    const t = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * (R + 3);
    g.globalAlpha = 0.25 + r() * 0.6;
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(Math.cos(t) * d, Math.sin(t) * d, 0.25 + r() * r() * 1.35, 0, 7);
    g.fill();
  }
  return { c, D };
}

async function draw({ board, name = '', moves = '', eco = '' }) {
  await fonts(name, moves, eco);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = BG;
  g.fillRect(0, 0, W, TOP);
  if (board && board.width) g.drawImage(board, 0, 0, W, TOP);
  g.fillStyle = PAPER;
  g.fillRect(0, TOP, W, H - TOP);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';

  // Name über die volle Breite, Grundlinie der ersten Zeile folgt der Schriftgrösse
  const n = setName(g, name, W - 2 * M);
  const lead = n.px * 1.06;
  let y = TOP + 40 + n.px * 0.86;
  g.font = nameFont(n.px);
  g.fillStyle = INK;
  n.lines.forEach((l, i) => g.fillText(l, M - n.px * 0.02, y + i * lead));
  y += (n.lines.length - 1) * lead;

  if (moves) {
    g.font = moveFont(28);
    g.fillStyle = SOFT;
    const right = eco ? STAMP.x - STAMP.r - 40 : W - M;
    setMoves(g, moves, right - M).forEach((l, i) =>
      g.fillText(l, M, y + Math.max(62, 34 + n.px * 0.42) + i * 42),
    );
  }

  g.fillStyle = ROUTE;
  g.fillRect(M, H - 92, (eco ? STAMP.x - STAMP.r - 40 : W - M) - M, 2);
  g.font = `italic 400 27px ${SERIF}`;
  g.fillStyle = INK;
  g.fillText('Arcline', M, H - 48);

  if (eco) {
    const s = stamp(eco);
    g.save();
    g.translate(STAMP.x, STAMP.y);
    g.rotate(STAMP.turn);
    g.globalAlpha = 0.74;
    g.globalCompositeOperation = 'multiply';
    g.drawImage(s.c, -s.D / 2, -s.D / 2, s.D, s.D);
    g.restore();
  }
  return c;
}

/* --- Kopieren, sichern, teilen --- */
// Alles entsteht sofort im Klick: Safari verlangt für Zwischenablage und Teilen die Nutzergeste.
// Nicht canvas.toBlob: das wartet auf Leerlauf und kommt bei laufendem Brett Sekunden später
const FILE = 'arcline.png';
const made = new WeakMap();
const url = (canvas) => {
  let m = made.get(canvas);
  if (!m) made.set(canvas, (m = { url: canvas.toDataURL('image/png') }));
  return m.url;
};
function blob(canvas) {
  url(canvas);
  const m = made.get(canvas);
  return (
    m.blob ||
    (m.blob = new Blob([Uint8Array.from(atob(m.url.split(',')[1]), (c) => c.charCodeAt(0))], {
      type: 'image/png',
    }))
  );
}
async function copy(canvas) {
  try {
    const cb = navigator.clipboard;
    const Item = window.ClipboardItem;
    if (!canvas || !cb || !cb.write || !Item) return false;
    const b = blob(canvas);
    let item;
    try {
      item = new Item({ 'image/png': Promise.resolve(b) });
    } catch (e) {
      item = new Item({ 'image/png': b });
    } // Ältere Browser nehmen nur ein fertiges Bild
    await cb.write([item]);
    return true;
  } catch (e) {
    return false;
  }
}
// Ausweichweg ohne navigator.clipboard (file://, http, alte Browser): auswählen und kopieren lassen
function byHand(node) {
  const s = getSelection();
  const at = document.activeElement;
  try {
    if (node.select) {
      node.focus({ preventScroll: true });
      node.select();
      node.setSelectionRange(0, node.value.length);
    } else {
      const r = document.createRange();
      r.selectNode(node);
      s.removeAllRanges();
      s.addRange(r);
    }
    return document.execCommand('copy');
  } catch (e) {
    return false;
  } finally {
    s.removeAllRanges();
    if (at && at.focus) at.focus({ preventScroll: true });
  }
}
// host: der offene Dialog, denn ausserhalb davon lässt sich nichts auswählen
async function copyText(text, host) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  const t = document.createElement('textarea');
  t.value = text;
  t.readOnly = true;
  t.className = 'by-hand';
  t.setAttribute('aria-hidden', 'true');
  (host || document.body).append(t);
  try {
    return byHand(t);
  } finally {
    t.remove();
  }
}
function save(canvas) {
  if (!canvas) return false;
  const a = document.createElement('a');
  const u = URL.createObjectURL(blob(canvas));
  a.href = u;
  a.download = FILE;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  return true;
}
const parcel = (canvas) => ({ files: [new File([blob(canvas)], FILE, { type: 'image/png' })] });
function canShare(canvas) {
  try {
    return !!navigator.share && !!navigator.canShare && navigator.canShare(parcel(canvas));
  } catch (e) {
    return false;
  }
}
// null: selbst abgebrochen, das ist kein Fehler
function share(canvas) {
  return navigator.share(parcel(canvas)).then(
    () => true,
    (e) => (e && e.name === 'AbortError' ? null : false),
  );
}

export const Postcard = { draw, copy, copyText, byHand, save, canShare, share, url };
