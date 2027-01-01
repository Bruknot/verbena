// Paso 0: de tools/artistas.txt saca las canciones más escuchadas de cada artista en Deezer.
// Uso: node tools/0-catalogo.mjs CARPETA   -> CARPETA/crudo.json (se puede relanzar: guarda lo ya hecho)
import { execFile } from 'child_process'; import fs from 'fs';
import { norm, artistOk } from '../match.js'; import { BAD } from '../music.js';
const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
const load = f => { try { return JSON.parse(fs.readFileSync(dir + '/' + f)); } catch (e) { return {}; } };
const curl = u => new Promise(r => execFile('curl', ['-sS', '-m', '15', u], { maxBuffer: 3e7 }, (e, o) => r(e ? '' : o)));
// Deezer admite 50 peticiones cada 5 s
let slot = 0; const wait = () => { const n = Date.now(); slot = Math.max(n, slot + 115); return new Promise(r => setTimeout(r, slot - n)); };
const get = async u => { for (let i = 0; i < 5; i++) { await wait(); try { const j = JSON.parse(await curl(u)); if (!j.error) return j; if (j.error.code === 800) return null; } catch (e) { /* reintento */ } await new Promise(z => setTimeout(z, 2000)); } return null; };
const pool = async (a, n, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < a.length) await f(a[i++]); })); };
const key = s => norm(s).replace(/ /g, '') || s.toLowerCase();
// en Deezer figuran con otro nombre
const ALIAS = JSON.parse(fs.readFileSync(new URL('./alias.json', import.meta.url)));
const list = {};
for (const l of fs.readFileSync(new URL('./artistas.txt', import.meta.url), 'utf8').split('\n')) {
  const m = /^\[(\w+)\] (.*)/.exec(l); if (!m) continue;
  for (const x of m[2].split(';')) { const star = x[0] === '*', n = x.replace(/^\*/, '').trim(), k = key(n); if (!n) continue; const o = list[k] = list[k] || { n, star: false, cats: [] }; o.star = o.star || star; if (o.cats.indexOf(m[1]) < 0) o.cats.push(m[1]); }
}
const A = load('artistas.json'); let c = 0;
await pool(Object.keys(list).filter(k => !A[k] || A[k].no || !A[k].top.length || (A[k].name && !A[k].ok && A[k].name.toLowerCase() !== list[k].n.toLowerCase())), 8, async k => {
  const bare = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let c0;
  if (ALIAS[list[k].n]) c0 = [await get('https://api.deezer.com/artist/' + ALIAS[list[k].n])].filter(Boolean);
  else {
    const r = await get('https://api.deezer.com/search/artist?limit=12&q=' + encodeURIComponent(list[k].n));
    c0 = ((r && r.data) || []).filter(x => key(x.name) === k).sort((a, b) => b.nb_fan - a.nb_fan);
    // entre nombres que solo difieren en tildes, el escrito igual: Raphael no es Raphaël
    const ex = c0.find(x => x.name.toLowerCase() === list[k].n.toLowerCase() && x.nb_fan > 3000);
    if (ex && c0[0] !== ex && bare(c0[0].name) === bare(ex.name)) c0.unshift(ex);
  }
  A[k] = { no: 1 };
  for (const hit of c0.slice(0, 4)) {           // hay fichas duplicadas y vacías
    const t = await get(`https://api.deezer.com/artist/${hit.id}/top?limit=60`); if (!t || !t.data || !t.data.length) continue;
    A[k] = { ok: 1, id: hit.id, name: hit.name, fan: hit.nb_fan, top: t.data.map(x => ({ id: x.id, t: x.title_short, v: x.title_version || '', r: x.rank, d: x.duration, p: !!x.preview, al: x.album.title, aid: x.artist.id, an: x.artist.name, co: (x.contributors || []).map(y => y.name) })) }; break;
  }
  if (++c % 200 === 0) { fs.writeFileSync(dir + '/artistas.json', JSON.stringify(A)); console.log(c); }
});
fs.writeFileSync(dir + '/artistas.json', JSON.stringify(A));
const LIVE = /\b(live|directo|en vivo|vivo|remix|mix|rmx|acoustic|ac[uú]stic[oa]|demo|unplugged|session|sesi[oó]n|versi[oó]n|version|edit|intro|interlude|outro|skit|medley|popurr[ií]|mashup|concierto|concert|reprise|a cappella|acapella|orchestral|sinf[oó]nic[oa])\b/i;
const songs = {};
for (const k of Object.keys(list)) {
  const a = A[k], L = list[k]; if (!a || !a.top) continue;
  const es = L.cats.some(c => /^(es60|es80|popes|rockes|indiees|rumba)$/.test(c)), mid = (es ? (L.star ? 18 : 7) : L.star ? 14 : a.fan > 3e6 ? 8 : a.fan > 1e6 ? 6 : a.fan > 2e5 ? 4 : a.fan > 3e4 ? 3 : 2),
    max = (es ? (L.star ? 36 : 16) : L.star ? 32 : a.fan > 3e6 ? 22 : a.fan > 1e6 ? 17 : a.fan > 2e5 ? 12 : a.fan > 3e4 ? 8 : 5), best = Math.max(...a.top.map(x => x.r), 1), got = {}; let n = 0;
  for (const x of a.top) {
    if (n >= max) break;
    const ver = x.v.replace(/\(?(feat|ft|with|con)\b[^)]*\)?|remaster\w*|\d{4}|radio edit|album version|single version|original (mix|version)|versi[oó]n original|deluxe/ig, '');
    const t = x.t.replace(/\s*[([](feat|ft|with|con|remaster|\d{4}|from|de la|banda)[^)\]]*[)\]]/ig, '').replace(/\s+(feat|ft)\.? .*$/i, '').replace(/\s-\s.*(remaster|version|versi[oó]n|edit|\d{4}).*$/i, '').trim();
    if (!x.p || x.aid !== a.id || x.d < 90 || x.r < best * 0.2 || LIVE.test(ver) || LIVE.test(t) || BAD.test(t + x.v + x.al) || /\b(live|directo|en vivo|unplugged|concierto|karaoke)\b/i.test(x.al)) continue;
    const nt = key(t); if (!nt || got[nt]) continue; got[nt] = 1;
    const name = ALIAS[L.n] ? L.n : a.name, sk = nt + '|' + a.id, co = x.co.filter((y, i) => key(y) !== key(a.name) && key(a.name).indexOf(key(y)) < 0 && x.co.findIndex(z => key(z) === key(y)) === i).slice(0, 2);
    n++; songs[sk] = { id: x.id, lk: k, mid: n <= mid && x.r >= best * (es ? 0.35 : 0.5), t, a: [name].concat(co).join(', ').replace(/, ([^,]*)$/, ' y $1'), main: name, r: x.r, n, star: L.star, fan: a.fan, cats: L.cats, dur: x.d, al: x.al };
  }
}
const S = Object.values(songs); console.log('artistas', Object.keys(list).length, 'sin encontrar', Object.keys(list).filter(k => !A[k] || !A[k].top || !A[k].top.length).map(k => list[k].n).join('; '));
console.log('canciones', S.length);
const D = load('pistas.json'); c = 0;
await pool(S.filter(x => !D[x.id]), 8, async x => { const r = await get('https://api.deezer.com/track/' + x.id); if (r) D[x.id] = [r.isrc || '', (r.release_date || '').slice(0, 4)]; if (++c % 1000 === 0) { fs.writeFileSync(dir + '/pistas.json', JSON.stringify(D)); console.log('pistas', c); } });
fs.writeFileSync(dir + '/pistas.json', JSON.stringify(D));
S.forEach(x => { [x.isrc, x.rel] = D[x.id] || ['', '']; });
fs.writeFileSync(dir + '/crudo.json', JSON.stringify(S)); console.log('listo');
