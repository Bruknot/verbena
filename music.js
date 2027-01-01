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
export const BAD = /karaoke|tribut|cover|instrumental|8.?bit|lullaby|made famous|originally|sped up|slowed|nightcore|ringtone|workout|canci[oó]n de cuna|versi[oó]n piano|arrullo|music ?box|caja de m[uú]sica/i;

async function deezer(q) {
  const r = await jsonp('https://api.deezer.com/search?q=' + e(q) + '&limit=25&output=jsonp');
  if (r.error) throw new Error(r.error.message || 'deezer');
  return (r.data || []).map(x => ({ t: x.title, a: x.artist.name, al: x.album.title, url: x.preview, img: x.album.cover_big, id: x.id, dur: x.duration }));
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
  if (s.id) {
    const x = await jsonp('https://api.deezer.com/track/' + s.id + '?output=jsonp').catch(() => null);
    if (x && x.preview) return { url: x.preview, img: x.album && x.album.cover_big };
    if (s.film) { if (!x) throw new Error('red'); return null; }   // sin el artista real no sabemos buscarla
  }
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
// Modo huecos. La letra se pide a LRCLIB en el momento; aquí solo guardamos tiempos (gaps.js).
export async function resolveGap(id, g) {
  const [lrc, off, gaps] = g;
  const [tr, ly] = await Promise.all([jsonp('https://api.deezer.com/track/' + id + '?output=jsonp'),
    fetch('https://lrclib.net/api/get/' + lrc).then(r => { if (!r.ok) throw new Error('letra'); return r.json(); })]);
  if (!tr.preview || !ly.syncedLyrics) return null;
  const L = [];
  ly.syncedLyrics.split('\n').forEach(row => {
    const x = row.replace(/\[[^\]]*\]/g, '').trim(), re = /\[(\d+):(\d+(?:\.\d+)?)\]/g; let m;
    while ((m = re.exec(row))) L.push([m[1] * 60 + Number(m[2]) - off, x]);
  });
  L.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
  const i = gaps[Math.floor(Math.random() * gaps.length)];
  if (!L[i] || !L[i + 1] || !L[i][1]) return null;
  return { url: tr.preview, img: tr.album && tr.album.cover_big, gap: { text: L[i][1], a: Math.max(3, L[i][0] - 0.12), b: L[i + 1][0], lines: L.slice(0, i).filter(x => x[0] > -4) } };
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
