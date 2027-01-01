// Paso 0f: la sintonía de cada serie. En una serie, lo que se reconoce es la cabecera, no la música de fondo.
// Uso: node tools/0f-sintonias.mjs CARPETA -> CARPETA/sintonias.json
import { execFile } from 'child_process'; import fs from 'fs';
const dir = process.argv[2], f = dir + '/sintonias.json', R = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms)); let slot = 0;
const raw = u => new Promise(r => execFile('curl', ['-sS', '-m', '15', u], { maxBuffer: 3e7 }, (e, o) => r(o || '')));
async function get(u) { for (let k = 0; k < 6; k++) { const now = Date.now(); slot = Math.max(now, slot + 125); await sleep(slot - now); try { const j = JSON.parse(await raw(u)); if (!j.error) return j; if (j.error.code !== 4) return null; await sleep(4000); } catch (e) { await sleep(800); } } return null; }
const strip = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’´`.]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const TH = /theme|main titles?|title (sequence|card)|sinton|cabecera|opening|\bintro\b|g[eé]n[eé]rique|\btema\b|banda sonora|sigla|end (credits|titles?)|\bop ?\d?\b/i;
const NO = /karaoke|8.?bit|lullaby|ringtone|workout|piano|music ?box|lo-?fi|remix|sped up|slowed|sleep|relax|guitar|ukulele|violin|trap|techno|metal version|epic|orgel|podcast|hip.?hop|drill|phonk|\bcover\b|acoustic|trailer|kazoo|edm|house version|marimba|harp\b|flute|mashup|season finale|game soundtrack/i;
const all = []; for (const l of fs.readFileSync(new URL('./seriestv.txt', import.meta.url), 'utf8').split('\n')) { const m = /^(\d{4}): (.*)/.exec(l); if (m) for (const x of m[2].split(';')) { const [t, o, who] = x.split('~'); all.push({ t, o: o || t, who: who || '', y: +m[1] }); } }
async function one(s) {
  const es = s.t.replace(/ \((serie|dibujos|\d+|Netflix)\)$/, ''), names = [s.o, es].map(strip), c = [];
  for (const q of Array.from(new Set([s.o + ' theme', s.o + ' main title ' + s.who, es + ' sintonia', es + ' serie tv']))) {
    const r = await get('https://api.deezer.com/search?limit=25&q=' + encodeURIComponent(q));
    for (const x of (r && r.data) || []) {
      const ti = strip(x.title), blob = x.title + ' ' + x.album.title; if (NO.test(blob + ' ' + x.artist.name) || x.duration < 20) continue;
      const inT = names.some(n => (' ' + ti + ' ').indexOf(' ' + n + ' ') >= 0), inA = names.some(n => strip(x.album.title).indexOf(n) === 0), w = s.who && strip(x.artist.name).split(' ').some(k => k.length > 4 && strip(s.who).split(' ').indexOf(k) >= 0);
      // el nombre de la serie en el título y pinta de sintonía, o su compositor con la cabecera en su disco
      if (!((inT && (TH.test(x.title) || /tv|serie|televis|themes|soundtrack|sinton/i.test(blob))) || (inA && TH.test(x.title)) || (inT && w))) continue;
      const short = names.some(n => n.length < 5), sc = (w ? 250 : 0) + (TH.test(x.title) ? 120 : 0) + (inT ? 80 : 0) + (x.rank || 0) / 1000 - (/live|directo/i.test(blob) ? 150 : 0);
      if (short && !w && !TH.test(x.title)) continue;
      c.push({ id: x.id, t: x.title_short || x.title, a: x.artist.name, r: x.rank || 0, al: x.album.title, w: !!w, sc });
    }
  }
  c.sort((a, b) => b.sc - a.sc); return c[0] || null;
}
const Q = all.filter(s => !(s.t in R)); let i = 0; console.log('pendientes', Q.length);
await Promise.all([1, 2, 3, 4, 5, 6].map(async () => { while (i < Q.length) { const s = Q[i++]; R[s.t] = await one(s); } })); fs.writeFileSync(f, JSON.stringify(R));
console.log(all.filter(s => R[s.t]).length, 'de', all.length, '\nsin:', all.filter(s => !R[s.t]).map(s => s.t).join('; '));
for (const s of all.filter(x => R[x.t])) console.log(s.y, s.t, '=>', R[s.t].t.slice(0, 45), '/', R[s.t].a.slice(0, 22), Math.round(R[s.t].r / 1000), R[s.t].w ? '*' : '');
