// Paso 0d: junta todo y escribe db.js. Uso: node tools/0d-base.mjs CARPETA hot-100.csv
import fs from 'fs'; import { norm, titleOk, artistOk } from '../match.js';
const [, , dir, csv] = process.argv, load = (f, d) => { try { return JSON.parse(fs.readFileSync(dir + '/' + f)); } catch (e) { return d; } };
const key = s => norm(s).replace(/ /g, ''), S = load('crudo.json', []), M = load('mano.json', []), IT = load('itunes.json', {}), V = load('ediciones.json', {}), A = load('artistas.json', {}), D = load('pistas.json', {});
// artistas vigentes: quitar uno de artistas.txt lo quita de la base
const keep = new Set(); for (const l of fs.readFileSync(new URL('./artistas.txt', import.meta.url), 'utf8').split('\n')) { const m = /^\[(\w+)\] (.*)/.exec(l); if (m) m[2].split(';').forEach(x => keep.add(norm(x.replace(/^\*/, '')).replace(/ /g, '') || x.toLowerCase())); }
const BB = {}; for (const l of fs.readFileSync(csv, 'utf8').split('\n').slice(1)) { const c = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g); if (!c || c.length < 4) continue; const f = c.map(x => x.replace(/,$/, '').replace(/^"|"$/g, '')); const k = key(f[2]) + '|' + key(f[3].split(/ (?:Featuring|With|&|x|,) /i)[0]), y = +f[0].slice(0, 4); if (y && (!BB[k] || y < BB[k])) BB[k] = y; }
const isrcY = x => { const n = /^[A-Z]{2}[A-Z0-9]{3}(\d\d)/.exec(x || ''); return n ? (+n[1] > 40 ? 1900 + +n[1] : 2000 + +n[1]) : 0; };
const OLD = ['es60', 'es80', 'rock', 'ochenta', 'disco', 'boleros', 'rumba', 'mexico', 'rocklat', 'bailes', 'italia', 'francia', 'reggae', 'metal'], stat = { itunes: 0, billboard: 0, deezer: 0, sin: 0 };
const STRICT = ['es60', 'es80', 'rock', 'ochenta', 'disco', 'boleros'], doubt = [];
function year(t, main, isrc, rel, cats, id) {
  const a = key(main), it = (IT[a] || {})[key(t)] || 0, bb = BB[key(t) + '|' + a] || 0, own = Math.min(...[isrcY(isrc), +rel || 0, V[id] || 0].filter(y => y > 1900), 9999);
  if (it || bb) { stat[it ? 'itunes' : 'billboard']++; return Math.min(it || 9999, bb || 9999, own); }
  // sin segunda fuente, una fecha reciente en un género antiguo suele ser una reedición: mejor no inventar
  if (cats.some(c => OLD.indexOf(c) >= 0)) doubt.push({ id, t, main });
  if (own < 9999 && V[id] && (own < 1995 || !cats.some(c => STRICT.indexOf(c) >= 0))) { stat.deezer++; return own; }
  if (own < 9999 && (own < 1990 || !cats.some(c => OLD.indexOf(c) >= 0))) { stat.deezer++; return own; }
  stat.sin++; return 0;
}
const out = {}, clean = s => String(s).replace(/[|\n]/g, ' ').trim(), map = { clasicos: 'es80', pop: 'popes', latino: 'latino', inter: 'rock', hoy: 'pop', exitos: 'fiesta' };
for (const x of S) {
  if (!keep.has(x.lk)) continue;
  const k = key(x.t) + '|' + key(x.main); if (out[k]) { x.cats.forEach(c => { if (out[k].c.indexOf(c) < 0) out[k].c.push(c); }); continue; }
  out[k] = { id: x.id, t: x.t, a: x.a, main: x.main, y: year(x.t, x.main, x.isrc, x.rel, x.cats, x.id), c: x.cats.slice(), lk: x.lk, mid: x.mid, hit: (x.star && x.n <= 6) || (x.fan > 1e6 && x.n <= 2) || (x.fan > 2e5 && x.n <= 1), f: 0 };
}
for (const x of M) {
  let c = map[x.cat] || x.cat; if (x.cat === 'fiesta') c = 'fiesta';
  const k = key(x.t) + '|' + key(x.film ? x.a : x.ra), auto = out[key(x.t) + '|' + key(x.ra)];
  const y = x.y || (auto && auto.y) || (x.disney ? 0 : year(x.t, x.ra, x.isrc, (D[x.id] || [])[1], [c, 'rock'], x.id));
  if (x.cat === 'clasicos' && y && y < 1980) c = 'es60';
  if (!x.film && auto) { auto.hit = true; if (x.y) auto.y = x.y; if (['fiesta', 'navidad'].indexOf(c) >= 0 && auto.c.indexOf(c) < 0) auto.c.push(c); continue; }
  out[k + (x.film ? '|f' : '')] = { id: x.id, t: x.t, a: x.a, main: x.ra, y, c: [c], hit: true, f: x.film ? 1 : 0 };
}
// Bandas sonoras por año (0e y 0f). Solo entran si el compositor coincide o el disco está revisado a mano.
const st = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const same = (a, b) => { const x = st(a), y = st(b); return !!y && (x.indexOf(y) >= 0 || x.split(' ').some(k => k.length > 3 && y.split(' ').indexOf(k) >= 0)); };
const rev = {}; fs.readFileSync(new URL('./descartes.txt', import.meta.url), 'utf8').split('\n').forEach(l => { const m = /^(si|no): (.*)/.exec(l); if (m) m[2].split(';').forEach(t => { rev[m[1] + t] = 1; }); });
const TV = /tv|theme|orchestra|players|soundtrack|geek music|hollywood|dominik hauser|g[eé]n[eé]rique|cinemati/i, have = {}, pelis = { bso: {}, series: {} };
Object.values(out).forEach(x => { if (x.f) { have[key(x.a) + '|' + key(x.t)] = 1; have[x.a + x.id] = 1; } });
function addFilm(s, x, lv) {
  const t = clean(x.t).replace(/\s*[([](from|de |de:|music from|theme from|original|main title theme from|tv )[^)\]]*[)\]]/gi, '').trim() || clean(x.t), k = key(s.t) + '|' + key(t);
  if (!key(t) || have[k] || have[s.t + x.id]) return; have[k] = have[s.t + x.id] = 1; pelis[s.cat][s.t] = 1;
  out['f|' + k] = { id: x.id, t, a: s.t, main: x.a, y: s.y, c: [s.cat], hit: lv === 1, mid: lv === 2, f: 1 };
}
const SB = load('bandas.json', {}), SI = load('sintonias.json', {});
for (const s of Object.values(SB)) {
  const good = s.tr.filter(x => same(x.a, s.who) || ((same(s.from, s.who) || rev['si' + s.t]) && x.r > 60000 && (x.r < 99000 || x.r > 101000)));
  if (s.cat === 'bso') good.slice(0, 5).forEach((x, n) => addFilm(s, x, n === 0 && x.r > 480000 ? 1 : n < 2 && x.r > 200000 ? 2 : 0));
  else {
    const h = SI[s.t]; if (h && !rev['no' + s.t] && (h.w || TV.test(h.a) || h.r < 99000 || h.r > 101000)) addFilm(s, h, h.r > 450000 ? 1 : h.r > 150000 || h.w ? 2 : 0);
    good.filter(x => same(x.a, s.who)).slice(0, 2).forEach(x => addFilm(s, x, 0));
  }
}
M.forEach(x => { if (x.film && pelis[x.cat]) pelis[x.cat][x.a] = 1; });
console.log('películas', Object.keys(pelis.bso).length, 'series', Object.keys(pelis.series).length);
const XMAS = /navidad|christmas|xmas|santa claus|silent night|noche de paz|villancico|no[eë]l\b|jingle|burrito sabanero|tamborilero|peces en el r[ií]o|winter wonderland|let it snow|vive le vent|weihnacht|natale|reyes magos|campana sobre|deck the hall|holy night|sleigh|little drummer|joy to the world|mistletoe|adeste/i;
Object.values(out).forEach(x => { if (!x.f && XMAS.test(x.t) && x.c.indexOf('navidad') < 0) { x.c = ['navidad']; x.hit = false; } });
const L = Object.values(out).filter(x => x.a && titleOk(x.t, x.t) && artistOk(x.a, x.a));
const FIX = {}; fs.readFileSync(new URL('./anios.txt', import.meta.url), 'utf8').split('\n').forEach(l => { const m = /^(\d+)\|(\d{4})/.exec(l); if (m) FIX[m[1]] = +m[2]; });
L.forEach(x => { if (FIX[x.id]) x.y = FIX[x.id]; });
// España: por artista (espana.txt) y por década. Va al final, con los años ya corregidos.
const ESP = {}; fs.readFileSync(new URL('./espana.txt', import.meta.url), 'utf8').split('\n').forEach(l => { const m = /^(\w+): (.*)/.exec(l); if (m) m[2].split(';').forEach(n => { const k = key(n); (ESP[k] = ESP[k] || []).push(m[1]); }); });
const ES = ['es60', 'es80', 'popes', 'rockes', 'indiees', 'rumba', 'urbes', 'rapes', 'cantau', 'catala', 'ot'];
const CT = {};
L.forEach(x => {
  if (x.f || x.c.indexOf('navidad') >= 0) return;
  const g = ESP[key(x.main)] || ESP[x.lk] || [];
  g.forEach(c => { if (c !== 'no' && x.c.indexOf(c) < 0) x.c.push(c); });
  // en catalán va aparte: sus dos más escuchadas cuentan como conocidas solo ahí
  if (g.indexOf('catala') >= 0) { x.c = ['catala']; CT[x.main] = (CT[x.main] || 0) + 1; x.hit = CT[x.main] <= 2; return; }
  if (x.y >= 1990 && g.indexOf('no') < 0 && x.c.some(c => ES.indexOf(c) >= 0)) x.c.push(x.y < 2000 ? 'es90' : x.y < 2010 ? 'es00' : x.y < 2020 ? 'es10' : 'es20');
});
fs.writeFileSync(new URL('../db.js', import.meta.url), '// Generado por tools/. id Deezer|título|artista o película|año|categorías|1 conocida, 2 intermedia, 0 resto + f si es película\nexport const DB = ' + '`' + L.map(x => [x.id, clean(x.t), clean(x.a), x.y, x.c.join(), (x.hit ? 1 : x.mid ? 2 : 0) + (x.f ? 'f' : '')].join('|')).join('\n').replace(/[`\\$]/g, '') + '`;\n');
fs.writeFileSync(dir + '/dudosas.json', JSON.stringify(doubt));
fs.writeFileSync(dir + '/base.json', JSON.stringify(L));
const by = f => { const o = {}; L.forEach(x => [].concat(f(x)).forEach(k => { o[k] = (o[k] || 0) + 1; })); return o; };
console.log(L.length, 'canciones;', L.filter(x => x.hit).length, 'conocidas;', L.filter(x => x.hit || x.mid).length, 'con las intermedias;', L.filter(x => x.y).length, 'con año', stat); console.log(by(x => x.c)); console.log(by(x => x.y ? Math.floor(x.y / 10) * 10 : 'sin'));
