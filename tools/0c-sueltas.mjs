// Paso 0c: busca en Deezer las canciones de sueltas.txt y las de songs.js. Uso: node tools/0c-sueltas.mjs CARPETA -> CARPETA/mano.json
import { execFile } from 'child_process'; import fs from 'fs'; import { PACKS } from './seleccion.js'; import { pick } from '../music.js';
const dir = process.argv[2], curl = u => new Promise(r => execFile('curl', ['-sS', '-m', '15', u], { maxBuffer: 3e7 }, (e, o) => r(o || '')));
const all = []; let cat = '';
for (const l of ['sueltas', 'bandas'].map(f => fs.readFileSync(new URL('./' + f + '.txt', import.meta.url), 'utf8')).join('\n').split('\n')) {
  const m = /^\[(\w+)\]/.exec(l); if (m) { cat = m[1]; continue; } if (!l || l[0] === '#') continue;
  const [t, a, y, real, id] = l.split('|'); if (a === 'Nadie' || real === 'Nadie') continue;
  all.push({ t, a, y: +y, real: real || a, film: !!real, cat, fixed: +id || 0 });
}
PACKS.forEach(p => p.songs.forEach(s => all.push({ t: s.t, a: s.a, y: 0, real: s.a, film: s.film, cat: p.id, disney: s.film })));
const out = [], miss = []; let i = 0;
await Promise.all([1, 2, 3, 4].map(async () => { while (i < all.length) {
  const s = all[i++]; let h = null;
  if (s.fixed) { out.push({ ...s, id: s.fixed, dur: 0, isrc: '', r: 0, ra: s.real }); continue; }
  for (const q of s.disney ? [s.t + ' ' + s.a, s.t] : [(s.t + ' ' + s.real).replace(/[¿?¡!.]/g, ''), s.t.replace(/\([^)]*\)/g, '') + ' ' + s.real]) {
    for (let k = 0; k < 3 && !h; k++) { try { const j = JSON.parse(await curl('https://api.deezer.com/search?limit=40&q=' + encodeURIComponent(q))); if (j.error) { await new Promise(z => setTimeout(z, 3000)); continue; } h = pick(j.data.map(x => ({ t: x.title, a: x.artist.name, al: x.album.title, url: x.preview, id: x.id, dur: x.duration, isrc: x.isrc, r: x.rank })), { t: s.t, a: s.disney ? s.a : s.real, film: s.disney }); break; } catch (e) { /* reintento */ } }
    await new Promise(z => setTimeout(z, 300)); if (h) break;
  }
  if (h) out.push({ ...s, id: h.id, dur: h.dur, isrc: h.isrc || '', r: h.r, ra: h.a }); else miss.push(s.t + ' / ' + s.real);
} }));
fs.writeFileSync(dir + '/mano.json', JSON.stringify(out)); console.log(out.length, 'de', all.length, '\nno:', miss.join('; '));
