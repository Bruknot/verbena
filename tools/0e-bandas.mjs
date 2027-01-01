// Paso 0e: bandas sonoras por año. Busca el disco de cada película o serie y se queda con sus pistas más escuchadas.
// Uso: node tools/0e-bandas.mjs CARPETA  -> CARPETA/bandas.json (se puede relanzar)
import { execFile } from 'child_process'; import fs from 'fs'; import { norm } from '../match.js';
const dir = process.argv[2], f = dir + '/bandas.json', R = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms)); let slot = 0;
const raw = u => new Promise(r => execFile('curl', ['-sS', '-m', '15', u], { maxBuffer: 3e7 }, (e, o) => r(o || '')));
async function get(u) { for (let k = 0; k < 6; k++) { const now = Date.now(); slot = Math.max(now, slot + 125); await sleep(slot - now); try { const j = JSON.parse(await raw(u)); if (!j.error) return j; if (j.error.code !== 4) return null; await sleep(4000); } catch (e) { await sleep(800); } } return null; }
const all = [];
for (const [file, cat] of [['peliculas.txt', 'bso'], ['seriestv.txt', 'series']]) for (const l of fs.readFileSync(new URL('./' + file, import.meta.url), 'utf8').split('\n')) {
  const m = /^(\d{4}): (.*)/.exec(l); if (!m) continue;
  for (const x of m[2].split(';')) { const [t, o, who] = x.split('~'); all.push({ t, o: o || t, who: who || '', y: +m[1], cat }); }
}
const OST = /soundtrack|banda sonora|motion picture|original score|\bscore\b|\bost\b|bande originale|colonna sonora|music from|m[uú]sica de la|original cast|television|series|the album|songs from|inspired by|themes?\b/i;
const NO = /karaoke|tribut|cover|8.?bit|lullaby|made famous|ringtone|workout|piano version|music ?box|lo-?fi|remix|sped up|slowed|meditation|sleep|relax|originally performed|in the style|vs\.|chillhop|orgel|podcast|audiolibro|hörspiel|read by|commentary|reimagined|epic version|trailer/i;
const strip = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const whoOk = (a, b) => { const x = strip(a), y = strip(b); return !!x && !!y && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0 || x.split(' ').some(w => w.length > 4 && y.split(' ').indexOf(w) >= 0)); };
const starts = (al, names) => names.some(n => { const a = strip(al), k = strip(n); return a === k || a.indexOf(k + ' ') === 0 || a.indexOf(k.replace(/^(the|el|la|los) /, '') + ' ') === 0; });
async function one(s) {
  const names = [s.o, s.t.replace(/ \((serie|dibujos|\d+|Netflix)\)$/, '')]; let best = null;
  for (const q of [s.o + ' soundtrack', s.o + ' ' + s.who, s.t + ' banda sonora']) {
    const r = await get('https://api.deezer.com/search/album?limit=15&q=' + encodeURIComponent(q));
    for (const a of (r && r.data) || []) {
      if (NO.test(a.title + ' ' + a.artist.name) || !starts(a.title, names)) continue;
      const w = whoOk(a.artist.name, s.who), ost = OST.test(a.title); if (!ost && !w) continue;
      const sc = (w ? 3 : 0) + (ost ? 2 : 0) + (/various|varios/i.test(a.artist.name) ? 1 : 0) + Math.min(a.nb_tracks, 20) / 20 + (strip(a.title).length < 60 ? 0.3 : 0);
      if (!best || sc > best.sc) best = { sc, id: a.id, title: a.title, who: a.artist.name, w };
    }
    if (best && best.sc >= 5) break;
  }
  const out = []; let from = '';
  const add = (x, al) => { if (!x.preview && x.readable === false || x.duration < 25 || NO.test(x.title + ' ' + al)) return; out.push({ id: x.id, t: x.title_short || x.title, a: x.artist.name, r: x.rank || 0 }); };
  if (best) { const r = await get(`https://api.deezer.com/album/${best.id}/tracks?limit=100`); ((r && r.data) || []).forEach(x => add(x, best.title)); from = best.title + ' / ' + best.who; }
  // la sintonía o canción suelta, si no hay disco
  if (!out.length) {
    for (const q of [s.o + ' theme ' + s.who, s.t + ' ' + s.who, s.t + ' sintonía']) {
      const r = await get('https://api.deezer.com/search?limit=20&q=' + encodeURIComponent(q));
      for (const x of (r && r.data) || []) { const blob = x.title + ' ' + x.album.title; if (names.some(n => (' ' + strip(blob) + ' ').indexOf(' ' + strip(n) + ' ') >= 0) && (s.who ? whoOk(x.artist.name, s.who) : /sinton|tema|theme|serie|banda sonora|opening|televisi/i.test(blob))) add(x, x.album.title); }
      if (out.length) { from = 'suelta'; break; }
    }
  }
  const seen = {}; out.sort((a, b) => b.r - a.r);
  return { from, tr: out.filter(x => { const k = norm(x.t); if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, 6) };
}
const Q = all.filter(s => !R[s.cat + '|' + s.t]); let i = 0, n = 0; console.log('pendientes', Q.length, 'de', all.length);
await Promise.all([1, 2, 3, 4, 5, 6].map(async () => { while (i < Q.length) { const s = Q[i++]; R[s.cat + '|' + s.t] = { ...s, ...(await one(s)) }; if (++n % 50 === 0) { fs.writeFileSync(f, JSON.stringify(R)); console.log(n); } } }));
fs.writeFileSync(f, JSON.stringify(R));
const V = Object.values(R); for (const c of ['bso', 'series']) { const L = V.filter(x => x.cat === c); console.log(c, L.length, 'con música', L.filter(x => x.tr.length).length, '\nsin:', L.filter(x => !x.tr.length).map(x => x.t).join('; ')); }
