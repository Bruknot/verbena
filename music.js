// Busca fragmentos de 30 s en Deezer y, si falla, en iTunes. Por JSONP: no hace falta servidor ni clave.
import { titleOk, artistOk, norm, sim } from './match.js';
let n = 0;
function jsonp(url, ms) {
  return new Promise((ok, no) => {
    const cb = '__vb' + Date.now() + '_' + (n++), s = document.createElement('script');
    const end = f => v => { clearTimeout(t); window[cb] = () => {}; s.remove(); f(v); };
    const t = setTimeout(() => end(no)(new Error('timeout')), ms || 8000);
    window[cb] = end(ok);
    s.onerror = () => end(no)(new Error('red'));
    s.src = url + '&callback=' + cb;
    document.head.appendChild(s);
  });
}
const e = encodeURIComponent;
const BAD = /karaoke|tribut|cover|instrumental|8.?bit|lullaby|made famous|originally|sped up|slowed|nightcore|ringtone|workout|canci[oó]n de cuna|versi[oó]n piano|arrullo|music ?box|caja de m[uú]sica/i;

async function deezer(q) {
  const r = await jsonp('https://api.deezer.com/search?q=' + e(q) + '&limit=25&output=jsonp');
  if (r.error) throw new Error(r.error.message || 'deezer');
  return (r.data || []).map(x => ({ t: x.title, a: x.artist.name, al: x.album.title, url: x.preview, img: x.album.cover_big }));
}
async function itunes(q) {
  const r = await jsonp('https://itunes.apple.com/search?term=' + e(q) + '&media=music&entity=song&country=ES&limit=25');
  return (r.results || []).map(x => ({ t: x.trackName, a: x.artistName, al: x.collectionName, url: x.previewUrl, img: (x.artworkUrl100 || '').replace('100x100', '500x500') }));
}
const inFilm = (x, s) => norm([x.t, x.al, x.a].join(' ').replace(/[()[\]-]/g, ' ')).indexOf(norm(s.a)) >= 0;
export function pick(list, s) {
  const ok = list.filter(x => x.url && !BAD.test(x.t + ' ' + x.a + ' ' + (x.al || '')) && titleOk(x.t, s.t) &&
    (s.film ? inFilm(x, s) : artistOk(x.a, s.a)));
  // preferimos el título más parecido y la versión de estudio
  const score = x => sim(norm(x.t), norm(s.t)) - (/live|directo|vivo|remix|acoustic|acústic/i.test(x.t + ' ' + (x.al || '')) ? 0.4 : 0)
    + (s.film && /banda sonora original|soundtrack|edici[oó]n especial/i.test(x.al) ? 0.3 : 0) + (s.film && /castellano|castilian/i.test(x.al + x.t) ? 0.15 : 0);
  return ok.map((x, i) => [score(x) - i * 0.004, x]).sort((a, b) => b[0] - a[0]).map(x => x[1])[0];
}
export async function resolve(s) {
  const q = s.q || (s.t + ' ' + s.a).replace(/[¿?¡!.]/g, '');
  let failed = 0;
  for (const f of [deezer, itunes]) {
    try {
      let hit = pick(await f(q), s);
      if (!hit && s.film) hit = pick(await f(s.t), s);
      if (hit) return { url: hit.url, img: hit.img };
    } catch (x) { failed++; }
  }
  if (failed === 2) throw new Error('red');
  return null;
}
export async function byArtist(name) {
  const out = [], seen = {};
  for (const f of [deezer, itunes]) {
    try {
      for (const x of await f(name)) {
        const k = norm(x.t);
        if (!x.url || seen[k] || !artistOk(name, x.a) || BAD.test(x.t + ' ' + x.al)) continue;
        seen[k] = 1;
        out.push({ t: x.t.replace(/\s*[([].*$|\s-\s.*$/g, '') || x.t, a: x.a, q: '', film: false });
      }
      if (out.length) break;
    } catch (x) { /* probamos la otra fuente */ }
  }
  return out.slice(0, 12);
}
