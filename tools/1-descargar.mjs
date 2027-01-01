// Paso 1: para el modo huecos, baja el fragmento y las letras candidatas de las canciones conocidas de base.json.
// Uso: node tools/1-descargar.mjs CARPETA_BASE CARPETA_SALIDA   (se puede relanzar)
import { execFile } from 'child_process'; import fs from 'fs'; import { titleOk, artistOk } from '../match.js';
const [, , base, dir] = process.argv; fs.mkdirSync(dir, { recursive: true });
const curl = a => new Promise(r => execFile('curl', ['-sS', '-m', '20', ...a], { maxBuffer: 3e7 }, (e, o) => r(e ? '' : o)));
let slot = 0; const wait = () => { const n = Date.now(); slot = Math.max(n, slot + 330); return new Promise(r => setTimeout(r, slot - n)); };
const get = async (u, dz) => { for (let i = 0; i < 4; i++) { if (dz) await wait(); try { const j = JSON.parse(await curl([u])); if (!j.error) return j; } catch (e) { /* reintento */ } await new Promise(z => setTimeout(z, 1500)); } return null; };
const e = encodeURIComponent, f = dir + '/songs.json', old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : [], have = new Set(old.map(x => x.id));
const todo = JSON.parse(fs.readFileSync(base + '/base.json')).filter(x => x.hit && !have.has(x.id)), out = old; let n = 0, c = 0; console.log('pendientes', todo.length);
await Promise.all(Array.from({ length: 6 }, async () => { while (n < todo.length) {
  const s = todo[n++], tr = await get('https://api.deezer.com/track/' + s.id, 1); if (!tr || !tr.preview) continue;
  const r = await get(`https://lrclib.net/api/search?track_name=${e(s.t.replace(/[¿?¡!]/g, ''))}&artist_name=${e(s.main)}`) || [];
  const l = r.filter(x => x.syncedLyrics && Math.abs(x.duration - tr.duration) <= 3 && titleOk(x.trackName, s.t) && artistOk(x.artistName, s.main)).sort((x, y) => Math.abs(x.duration - tr.duration) - Math.abs(y.duration - tr.duration)).slice(0, 5);
  if (l.length && !fs.existsSync(`${dir}/${s.id}.mp3`)) await curl(['-o', `${dir}/${s.id}.mp3`, tr.preview]);
  out.push({ t: s.t, a: s.a, id: s.id, lrc: l.map(x => ({ id: x.id, text: x.syncedLyrics })) });
  if (++c % 200 === 0) { fs.writeFileSync(f, JSON.stringify(out)); console.log(c); }
} })); fs.writeFileSync(f, JSON.stringify(out)); console.log('fin', out.length, 'con letra', out.filter(x => x.lrc.length).length);
