// Modo Palabra: escucha lo que se canta, comprueba que sale la palabra y averigua qué canción es por la letra.
export const toks = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’´`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const forms = w => { const k = toks(w).join(''); return [k, k + 's', k + 'es'].concat(/es$/.test(k) ? [k.slice(0, -2), k.slice(0, -1)] : /s$/.test(k) ? [k.slice(0, -1)] : []); };
export const isWord = (t, w) => forms(w).indexOf(t) >= 0;
export const says = (text, w) => toks(text).some(t => isWord(t, w));

/* ---------- índice: qué palabras tiene cada canción (carpeta lyr) ---------- */
const V = '1';
let IDS = null; const shards = {};
let load = f => fetch('./lyr/' + f + '.txt?v=' + V).then(r => { if (!r.ok) throw new Error('indice'); return r.text(); });
export const setLoader = f => { load = f; };
const once = f => shards[f] || (shards[f] = load(f).catch(e => { delete shards[f]; throw e; }));
function hash(w) { let n = 0; for (let i = 0; i < w.length; i++) n = (n * 31 + w.charCodeAt(i)) % 65521; return n % 128; }
async function posting(w) {
  const s = '\n' + await once(hash(w)), i = s.indexOf('\n' + w + ' '); if (i < 0) return null;
  const a = i + w.length + 2, j = s.indexOf('\n', a); let n = -1;
  return s.slice(a, j < 0 ? undefined : j).split(',').map(x => { n += parseInt(x, 36) + 1; return n; });
}
async function ids() { if (!IDS) IDS = (await once('ids')).split('\n').map(l => l.split(':').map(Number)); return IDS; }
export async function withWord(w) {
  const all = await ids(), on = {};
  (await Promise.all(forms(w).map(posting))).forEach(p => { if (p) p.forEach(n => { on[n] = 1; }); });
  return Object.keys(on).map(n => all[n]);
}
export const warm = w => withWord(w).catch(() => {});
// Mejores candidatas que contienen la palabra, con la parte de lo cantado que explican (0 a 1).
export async function rank(text, w) {
  const all = await ids(), N = all.length, T = Array.from(new Set(toks(text).slice(-60)));
  const ps = await Promise.all(T.map(posting)), must = {}, sc = {}; let total = 0;
  (await Promise.all(forms(w).map(posting))).forEach(p => { if (p) p.forEach(n => { must[n] = 1; }); });
  T.forEach((t, i) => { const p = ps[i]; if (!p) return; const idf = Math.log(N / p.length); total += idf; p.forEach(n => { if (must[n]) sc[n] = (sc[n] || 0) + idf; }); });
  return Object.keys(sc).map(n => ({ id: all[n][0], lrc: all[n][1], n: +n, sc: sc[n], part: sc[n] / (total || 1) })).sort((a, b) => b.sc - a.sc || a.n - b.n).slice(0, 8);
}
// Cuántas palabras cantadas aparecen seguidas y en orden en la letra, dejando pasar las mal oídas.
export function align(text, lyric) {
  const q = toks(text).slice(-60), L = toks(lyric), at = {}; L.forEach((t, i) => { (at[t] = at[t] || []).push(i); });
  let prev = {}, best = 0;                       // mejor cadena que acaba en cada posición de la letra
  const chains = [];
  q.forEach((t, k) => { (at[t] || []).forEach(i => { let s = 1; for (let c = chains.length - 1; c >= 0 && k - chains[c][0] <= 5; c--) { const d = i - chains[c][1], e = k - chains[c][0]; if (e > 0 && d > 0 && d <= 6) s = Math.max(s, chains[c][2] + 1 - 0.1 * (Math.abs(d - e))); } chains.push([k, i, s]); if (s > best) best = s; }); });
  return { run: best, part: best / (q.length || 1) };
}
const lyricOf = id => fetch('https://lrclib.net/api/get/' + id).then(r => r.json()).then(j => j.plainLyrics || '').catch(() => '');
// sure: se puede dar por buena sin preguntar a nadie.
export async function guess(text, w, getLyric) {
  const n = toks(text).length; if (n < 3) return null;
  const top = (await rank(text, w)).slice(0, 6); if (!top.length) return null;
  const al = await Promise.all(top.map(x => (getLyric || lyricOf)(x.lrc).then(l => align(text, l))));
  const r = top.map((x, i) => Object.assign({}, x, al[i])).sort((a, b) => b.run - a.run || a.n - b.n), a = r[0];
  return Object.assign(a, { sure: a.run >= 4.5 && a.part >= 0.45, next: r[1] ? r[1].run : 0 });
}

/* ---------- micrófono ---------- */
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canHear = !!SR;
// Escucha a trozos y se relanza sola: así va igual en Android y en iPhone.
export function listen(lang, onText, onFail) {
  let live = true, done = '', part = '', r = null, t0 = 0, quick = 0;
  const emit = () => { if (live) onText((done + ' ' + part).trim()); };
  const go = () => {
    if (!live) return; r = new SR(); r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1; t0 = Date.now();
    r.onresult = e => { let f = '', p = ''; for (let i = 0; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) f += ' ' + x[0].transcript; else p += ' ' + x[0].transcript; } part = (f + p).trim(); emit(); };
    r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].indexOf(e.error) >= 0 && live) { live = false; onFail(e.error); } };
    r.onend = () => { done = (done + ' ' + part).trim(); part = ''; if (!live) return; quick = Date.now() - t0 < 400 ? quick + 1 : 0; if (quick > 5) { live = false; onFail('fin'); } else setTimeout(go, 80); };
    try { r.start(); } catch (e) { live = false; onFail('inicio'); }
  };
  go();
  return { stop() { live = false; try { r.abort(); } catch (e) { /* ya estaba parado */ } } };
}
