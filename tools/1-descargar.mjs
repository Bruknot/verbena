// Paso 1: para el modo huecos, baja el fragmento y las letras sincronizadas candidatas de todo el catálogo, primero lo más conocido.
// Uso: node tools/1-descargar.mjs CARPETA_BASE CARPETA_SALIDA   -> songs.jsonl y ID.mp3 (se puede relanzar: sigue donde iba)
import { execFile } from 'child_process'; import fs from 'fs'; import { titleOk, artistOk } from '../match.js';
const [, , base, dir] = process.argv; fs.mkdirSync(dir, { recursive: true });
const f = dir + '/songs.jsonl', e = encodeURIComponent, nap = ms => new Promise(r => setTimeout(r, ms));
const curl = a => new Promise(r => execFile('curl', ['-sS', '-m', '20', ...a], { maxBuffer: 3e7 }, (x, o) => r(x ? '' : o)));
let slot = 0; const wait = () => { const n = Date.now(); slot = Math.max(n, slot + 170); return nap(slot - n); };   // Deezer: 50 peticiones cada 5 s
const get = async (u, dz) => { for (let i = 0; i < 5; i++) { if (dz) await wait(); try { const j = JSON.parse(await curl([u])); if (!j.error) return j; if (j.error.code === 800) return {}; } catch (x) { /* reintento */ } await nap(1500 * (i + 1)); } return null; };
const done = new Set(fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).id) : []);
const rank = x => x.hit ? 0 : x.mid ? 1 : x.f ? 3 : 2;
const todo = JSON.parse(fs.readFileSync(base + '/base.json')).filter(x => !done.has(x.id)).sort((a, b) => rank(a) - rank(b));
const out = fs.createWriteStream(f, { flags: 'a' }); let n = 0, c = 0, ok = 0, fail = 0; console.log('pendientes', todo.length);
const clean = t => t.replace(/\s*[([].*$/, '').replace(/\s+-\s.*$/, '').replace(/[¿?¡!]/g, '').trim();
await Promise.all(Array.from({ length: 10 }, async () => { while (n < todo.length) {
  const s = todo[n++], who = s.main || s.a, tr = await get('https://api.deezer.com/track/' + s.id, 1);
  if (!tr) { fail++; continue; }                               // fallo de red: se reintenta al relanzar
  let l = [], net = false;
  if (tr.preview) {
    const qs = [`track_name=${e(s.t.replace(/[¿?¡!]/g, ''))}&artist_name=${e(who)}`, `q=${e(clean(s.t) + ' ' + who)}`];
    for (const q of qs) {
      const r = await get('https://lrclib.net/api/search?' + q); if (!Array.isArray(r)) { net = true; continue; }
      l = r.filter(x => x.syncedLyrics && Math.abs(x.duration - tr.duration) <= 3 && titleOk(x.trackName, s.t) && artistOk(x.artistName, who)).sort((x, y) => Math.abs(x.duration - tr.duration) - Math.abs(y.duration - tr.duration)).slice(0, 5);
      if (l.length) break;
    }
    if (!l.length && net) { fail++; continue; }
    const mp3 = `${dir}/${s.id}.mp3`;
    if (l.length && !fs.existsSync(mp3)) { for (let i = 0; i < 3 && !fs.existsSync(mp3); i++) { await curl(['-f', '-o', mp3 + '.tmp', tr.preview]); try { if (fs.statSync(mp3 + '.tmp').size > 50000) fs.renameSync(mp3 + '.tmp', mp3); } catch (x) { await nap(1000); } } if (!fs.existsSync(mp3)) { fail++; continue; } }
  }
  if (l.length) ok++;
  out.write(JSON.stringify({ t: s.t, a: s.a, id: s.id, lrc: l.map(x => ({ id: x.id, text: x.syncedLyrics })) }) + '\n');
  if (++c % 500 === 0) console.log(c, 'con letra', ok, 'fallos', fail);
} })); out.end(); console.log('fin', c, 'con letra', ok, 'fallos', fail);
