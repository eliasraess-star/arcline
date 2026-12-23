// node build.js <Ordner mit a.tsv..e.tsv>  ->  atlas.json   (npm i chess.js@0.10.3)
const fs = require('fs');
const { Chess } = require('chess.js');
const dir = process.argv[2];
const fnv = (s) => {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  return (x >>> 0).toString(36);
};
const epd = (f) => f.split(' ').slice(0, 4).join(' ');
const rows = [];
for (const l of 'abcde') {
  for (const r of fs.readFileSync(`${dir}/${l}.tsv`, 'utf8').trim().split('\n').slice(1)) {
    const [eco, name, pgn] = r.split('\t');
    rows.push({ k: `${eco}|${name}`, pgn });
  }
}
const names = [...new Set(rows.map((r) => r.k))].sort();
const ni = new Map(names.map((n, i) => [n, i]));
const P = [];
const ix = new Map();
const get = (e, par) => {
  if (!ix.has(e)) {
    ix.set(e, P.length);
    P.push({ e, n: -1, par, ed: new Map() });
  }
  return ix.get(e);
};
get(epd(new Chess().fen()), -1);
for (const r of rows) {
  const g = new Chess();
  let c = 0;
  for (const s of r.pgn
    .replace(/\d+\.+\s*/g, '')
    .trim()
    .split(/\s+/)) {
    const m = g.move(s, { sloppy: true });
    if (!m) throw r.pgn;
    const id = get(epd(g.fen()), c);
    P[c].ed.set(m.san, id);
    c = id;
  }
  if (P[c].n < 0) P[c].n = ni.get(r.k);
}
const near = (i) => {
  while (i > 0 && P[i].n < 0) i = P[i].par;
  return i;
};
const reach = (i) => {
  const seen = new Set([i]);
  const st = [i];
  let c = 0;
  while (st.length) {
    for (const j of P[st.pop()].ed.values()) {
      if (!seen.has(j)) {
        seen.add(j);
        if (P[j].n >= 0) c++;
        st.push(j);
      }
    }
  }
  return c;
};
P.forEach((p, i) => (p.a = reach(i)));
const out = {
  names,
  P: P.map((p) => [
    fnv(p.e),
    p.n,
    p.par < 0 ? -1 : p.n >= 0 ? -1 : near(p.par),
    p.a,
    [...p.ed].map(([s, j]) => `${s}:${j}`).join(' '),
  ]),
};
fs.writeFileSync(process.argv[3] || 'atlas.json', JSON.stringify(out));
const by = new Map(out.P.map((p) => [p[0], p]));
const g = new Chess();
['e4', 'c5', 'Nf3'].forEach((m) => g.move(m));
console.log({
  zeilen: rows.length,
  stellungen: P.length,
  namen: names.length,
  eindeutig: new Set(names.map((n) => n.slice(4))).size,
  nachNf3: by.get(fnv(epd(g.fen())))[3],
  hashes: by.size,
});
