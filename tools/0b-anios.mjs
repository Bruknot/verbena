// Paso 0b: para canciones con año dudoso, mira todas sus ediciones en Deezer y guarda la más antigua.
// Uso: node tools/0b-anios.mjs CARPETA   (después de un primer 0d-base; luego se repite 0d-base)
import { execFile } from 'child_process'; import fs from 'fs'; import { norm, artistOk } from '../match.js';
const dir = process.argv[2], load = (f, d) => { try { return JSON.parse(fs.readFileSync(dir + '/' + f)); } catch (e) { return d; } };
const L = load('dudosas.json', []), V = load('ediciones.json', {}), AL = load('albumes.json', {}), key = s => norm(s).replace(/ /g, '');
let slot = 0; const wait = () => { const n = Date.now(); slot = Math.max(n, slot + 115); return new Promise(r => setTimeout(r, slot - n)); };
const get = async u => { for (let i = 0; i < 5; i++) { await wait(); try { const j = JSON.parse(await new Promise(r => execFile('curl', ['-sS', '-m', '15', u], { maxBuffer: 3e7 }, (e, o) => r(o || '')))); if (!j.error) return j; if (j.error.code === 800) return null; } catch (e) { /* reintento */ } await new Promise(z => setTimeout(z, 2000)); } return null; };
const save = () => { fs.writeFileSync(dir + '/ediciones.json', JSON.stringify(V)); fs.writeFileSync(dir + '/albumes.json', JSON.stringify(AL)); };
const todo = L.filter(x => V[x.id] === undefined); let i = 0, n = 0; console.log('pendientes', todo.length);
await Promise.all(Array.from({ length: 8 }, async () => { while (i < todo.length) {
  const x = todo[i++], r = await get(`https://api.deezer.com/search?limit=60&q=${encodeURIComponent(`artist:"${x.main.replace(/"/g, '')}" track:"${x.t.replace(/"/g, '').replace(/\([^)]*\)/g, '').trim()}"`)}`);
  const al = [...new Set(((r && r.data) || []).filter(y => key(y.title) === key(x.t) && artistOk(y.artist.name, x.main) && !/live|directo|vivo/i.test(y.title + y.album.title)).map(y => y.album.id))].slice(0, 9);
  for (const a of al) if (AL[a] === undefined) { const d = await get('https://api.deezer.com/album/' + a); AL[a] = d ? +(d.release_date || '').slice(0, 4) || 0 : 0; }
  V[x.id] = Math.min(...al.map(a => AL[a]).filter(y => y > 1900), 9999);
  if (++n % 200 === 0) { save(); console.log(n); }
} })); save(); console.log('fin');
