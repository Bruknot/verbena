// Paso 4: baja de LRCLIB las letras de todo el catálogo para calcular el índice del modo Palabra. Solo se usan aquí; no se publican.
// Uso: node tools/4-letras.mjs CARPETA_BASE   -> CARPETA/letras.jsonl (se puede relanzar)
import { execFile } from 'child_process'; import fs from 'fs'; import { titleOk, artistOk } from '../match.js';
const dir = process.argv[2], f = dir + '/letras.jsonl', have = new Set(fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)[0]) : []);
const L = JSON.parse(fs.readFileSync(dir + '/base.json')).filter(x => !have.has(x.id) && !(x.f && !x.hit && !x.mid)).sort((a, b) => (b.hit ? 2 : b.mid ? 1 : 0) - (a.hit ? 2 : a.mid ? 1 : 0));
const curl = u => new Promise(r => execFile('curl', ['-sS', '-m', '20', u], { maxBuffer: 3e7 }, (e, o) => r(e ? '' : o))), e = encodeURIComponent;
const out = fs.createWriteStream(f, { flags: 'a' }); let i = 0, n = 0, ok = 0; console.log('pendientes', L.length);
await Promise.all(Array.from({ length: 8 }, async () => { while (i < L.length) {
  const s = L[i++], who = s.main || s.a; let r = null;
  for (let k = 0; k < 3 && !r; k++) { try { const j = JSON.parse(await curl(`https://lrclib.net/api/search?track_name=${e(s.t.replace(/[¿?¡!]/g, ''))}&artist_name=${e(who)}`)); if (Array.isArray(j)) r = j; } catch (x) { await new Promise(z => setTimeout(z, 1500)); } }
  if (!r) continue;
  const c = r.filter(x => x.plainLyrics && titleOk(x.trackName, s.t) && artistOk(x.artistName, who)).sort((a, b) => b.plainLyrics.length - a.plainLyrics.length), h = c[Math.floor(c.length / 2)];
  if (h) ok++; out.write(JSON.stringify([s.id, h ? h.id : 0, h ? h.plainLyrics : '']) + '\n');
  if (++n % 1000 === 0) console.log(n, 'con letra', ok);
} })); out.end(); console.log('fin', n, ok);
