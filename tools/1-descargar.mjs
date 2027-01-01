// Paso 1: busca cada canción en Deezer y LRCLIB y guarda fragmento + letras candidatas en la carpeta indicada.
// Uso: node tools/1-descargar.mjs CARPETA
import { execFile } from 'child_process'; import fs from 'fs';
import { PACKS } from '../songs.js'; import { pick } from '../music.js'; import { titleOk, artistOk } from '../match.js';
const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
const curl = a => new Promise(r => execFile('curl', ['-sS', '-m', '15', ...a], { maxBuffer: 3e7 }, (e, o) => r(e ? '' : o)));
const get = async u => { for (let i = 0; i < 3; i++) { try { const j = JSON.parse(await curl([u])); if (!j.error) return j; } catch (e) { /* reintento */ } await new Promise(z => setTimeout(z, 1500)); } return null; };
const e = encodeURIComponent, all = PACKS.flatMap(p => p.songs), out = []; let n = 0;
async function lane() {
  while (n < all.length) {
    const i = n++, s = all[i], q = s.q || (s.t + ' ' + s.a).replace(/[¿?¡!.]/g, '');
    let hit = null;
    for (const x of s.film ? [q, s.t] : [q]) {
      const r = await get('https://api.deezer.com/search?limit=25&q=' + e(x));
      hit = hit || pick(((r && r.data) || []).map(x => ({ t: x.title, a: x.artist.name, al: x.album.title, url: x.preview, id: x.id, dur: x.duration })), s);
    }
    if (!hit) { console.log('sin audio:', s.t); continue; }
    await curl(['-o', `${dir}/${hit.id}.mp3`, hit.url]);
    const a = s.film ? hit.a : s.a.split(/ y | & /)[0];
    const f = (await get(`https://lrclib.net/api/search?track_name=${e(s.t.replace(/[¿?¡!]/g, ''))}&artist_name=${e(a)}`) || []).concat(s.film ? await get('https://lrclib.net/api/search?q=' + e(s.t + ' ' + s.a)) || [] : []);
    const l = f.filter(x => x.syncedLyrics && Math.abs(x.duration - hit.dur) <= 3 && titleOk(x.trackName, s.t) && (s.film || artistOk(x.artistName, s.a)))
      .sort((x, y) => Math.abs(x.duration - hit.dur) - Math.abs(y.duration - hit.dur)).slice(0, 6);
    out.push({ t: s.t, a: s.a, id: hit.id, lrc: l.map(x => ({ id: x.id, text: x.syncedLyrics })) });
  }
}
await Promise.all(Array.from({ length: 6 }, lane));
fs.writeFileSync(dir + '/songs.json', JSON.stringify(out));
console.log(out.length, 'con audio;', out.filter(x => x.lrc.length).length, 'con letra sincronizada');
