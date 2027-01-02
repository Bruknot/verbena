import { GROUPS, CATS, ERAS } from './cats.js?v=5';
import { titleOk, artistOk, norm } from './match.js';
import { resolve, resolveGap, byArtist } from './music.js?v=4';
import * as net from './net.js?v=3';
import { says, isWord, toks, guess, withWord, warm, listen, canHear } from './palabra.js?v=2';

const $ = q => document.querySelector(q), app = $('#app');
const COLORS = ['#ff6b4f', '#ffcb3d', '#45d9a6', '#74c7ff', '#ff9ecb', '#cbb0ff'];
const NAMES = ['Tomates', 'Limones', 'Mentas', 'Arándanos', 'Chicles', 'Uvas'];
const LEVELS = [1, 2, 5, 10, 29], LPTS = [200, 150, 100, 70, 50];
const ANSWER_S = 25, WORD_S = 45, AGAIN_S = 20, SING_S = 40, OPT_S = 20;
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('vb_' + k)); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('vb_' + k, JSON.stringify(v)); } catch (e) { /* modo privado */ } },
  del(k) { try { localStorage.removeItem('vb_' + k); } catch (e) { /* modo privado */ } }
};
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

// El catálogo pesa: solo lo descarga quien crea la partida, no los móviles.
let DB = null, GAPS = {}, BYID = {}, WORDS = [];
const loadDb = () => DB ? Promise.resolve() : Promise.all([import('./db.js?v=9'), import('./gaps.js?v=12'), import('./words.js?v=2')]).then(m => {
  GAPS = m[1].GAPS;
  WORDS = m[2].WORDS.split('\n').map(l => { const x = l.split('|'); return { w: x[0], lang: x[1], ex: x[2].split(',').map(e => e.split(':').map(Number)) }; });
  DB = m[0].DB.split('\n').map(l => { const x = l.split('|'); return { id: +x[0], t: x[1], a: x[2], y: +x[3], c: x[4].split(','), lv: x[5][0], film: x[5][1] === 'f' }; });
  DB.forEach(s => { if (!s.film || !BYID[s.id]) BYID[s.id] = s; });
});
const ranged = () => cfg.from || cfg.to;
// Canciones que cumplen los ajustes, agrupadas por categoría.
function choose() {
  const out = {}; if (!DB) return out;
  cfg.cats.forEach(c => { out[c] = []; });
  DB.forEach(s => {
    if ((cfg.level === 'hits' && s.lv !== '1') || (cfg.level === 'medias' && s.lv === '0')) return;
    if (ranged() && (!s.y || s.y < (cfg.from || 0) || s.y > (cfg.to || 9999))) return;
    s.c.forEach(c => { if (out[c]) out[c].push(s); });
  });
  return out;
}
const count = () => { const ids = {}, o = choose(); Object.keys(o).forEach(c => o[c].forEach(s => { ids[s.id + s.a] = 1; })); return Object.keys(ids).length; };

let role = 'home';            // home | setup | host | join | phone
let S = null, link = null, online = true, busy = false;
let quiet = false;             // la tele lleva un rato callada
let P = null, got = null;     // móvil: sesión y último estado recibido
let cfg = Object.assign({ kind: 'mezcla', wlang: 'es', rounds: 10, answer: 'texto', sound: 'tele', minus: 0, phones: false, level: 'hits', from: 0, to: 0, cats: CATS.filter(c => c.def).map(c => c.id), artists: '', teams: NAMES.slice(0, 2), local: false }, store.get('cfg', {}));

/* ---------- audio ---------- */
const A = new Audio(); A.preload = 'auto';
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let ctx = null, unlocked = false;
// Los navegadores solo dejan sonar audio si nace de un toque: aprovechamos el primero.
function unlock() {
  if (!unlocked) {
    unlocked = true; A.src = SILENCE; const p = A.play(); if (p) p.catch(() => {});
    if (role === 'phone') { aud = {}; setTimeout(() => { phoneAudio(); render(); }, 150); }
  }
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch (e) { /* sin pitidos */ }
}
function beep(notes) {
  if (!ctx) return;
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.11;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.24);
  });
}
function play() {
  const p = A.play();
  if (p) p.catch(e => { if (e.name === 'NotAllowedError') { S.needTap = true; sync(); } });
}
let wake = null;
async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* no pasa nada */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && (role === 'host' || role === 'phone')) keepAwake(); });

/* ---------- motor: solo corre en la pantalla principal ---------- */
function newGame() {
  return {
    code: '', local: cfg.local, phase: 'lobby', round: 0, rounds: cfg.rounds, kindCfg: cfg.kind, kind: 'clasico',
    answer: cfg.local ? 'voz' : cfg.answer, level: 0, buzz: null, out: [], claim: {}, queue: [], error: '',
    teams: makeTeams(), players: {}, hear: hearAll(), minus: cfg.minus, sk: 0, turnN: 0, sung: []
  };
}
// Sin tele, o eligiendo entre cuatro, cada móvil pone la música.
const hearAll = () => cfg.sound === 'todos' || cfg.phones || cfg.kind === 'opciones';
const makeTeams = () => cfg.teams.map((n, i) => ({ name: n.trim() || NAMES[i], color: COLORS[i], score: 0 }));
// Ajustes nuevos en la misma sala: nadie tiene que volver a entrar.
function applyCfg() {
  S.rounds = cfg.rounds; S.kindCfg = cfg.kind; S.answer = S.local ? 'voz' : cfg.answer; S.hear = hearAll(); S.minus = cfg.minus;
  S.teams = makeTeams(); S.queue = []; ahead = null; S.round = 0; S.song = null; S.error = ''; S.sung = [];
  Object.keys(S.players).forEach(k => { S.players[k].team = Math.min(S.players[k].team, S.teams.length - 1); });
  S.editing = false;
}
function edit() { S.phase = 'lobby'; S.round = 0; S.song = null; S.editing = true; cfg.local = S.local; A.pause(); sync(); render(); }
function save() { store.set('game', S); }
function sync() {
  save(); if (!S.editing) render();   // en ajustes no redibujamos: alguien está escribiendo
  if (link) link.push(pub());
}
// Lo que ven los móviles. La canción solo viaja cuando toca enseñarla.
function pub() {
  const show = S.phase === 'judge' || S.phase === 'reveal' || S.kind === 'huecos';
  return {
    phase: S.phase, round: S.round, rounds: S.rounds, kind: S.kind, answer: S.answer, level: S.level, stopped: !!S.stopped,
    buzz: S.buzz, out: S.out, claim: S.claim, teams: S.teams, players: S.players, film: !!(S.song && S.song.film),
    song: show && S.song ? { t: S.song.t, a: S.song.a, y: S.song.y || 0 } : null, rb: !!S.rb, editing: !!S.editing, hear: !!S.hear,
    left: ['buzz', 'word', 'wsing'].indexOf(S.phase) >= 0 && S.limit ? Math.max(0, S.limit - 1500 - Date.now()) : 0, turn: S.turn, val: S.val, nobody: !!S.nobody, gain: S.gain, snd: snd(), opt: optPub(), lyr: lyrPub(), w: S.kind === 'palabra' ? { w: S.word, cut: S.cut || 0, sample: !!S.sample, lang: S.wlang, heard: S.heard || '', note: S.note || '', guess: S.phase === 'wjudge' ? S.guess || null : null } : null
  };
}
// Lo que necesita un móvil para sonar igual que la tele. sk cambia cada vez que se arranca desde otro punto.
function top() {
  if (S.kind === 'huecos' && S.song && S.phase !== 'reveal') return S.phase === 'check' ? Math.min(29.5, S.song.gap.b + 0.5) : S.song.gap.a;
  return S.kind === 'segundo' && S.phase !== 'reveal' ? LEVELS[S.level] : 29.5;
}
function snd() {
  if (!S.song || !S.song.url || ['play', 'opts', 'buzz', 'judge', 'sing', 'check', 'reveal'].indexOf(S.phase) < 0) return null;
  const mode = S.phase === 'buzz' || S.phase === 'judge' ? 'pause' : S.phase === 'sing' || S.stopped ? 'stop' : 'play';
  return { url: S.song.url, key: S.sk, pos: A.currentTime, top: top(), mode };
}
function lyrPub() {
  if (S.kind !== 'huecos' || !S.song || !S.song.gap) return null;
  const g = S.song.gap;
  return { L: g.lines, a: g.a, mask: g.text.split(/\s+/).map(w => Math.min(12, w.length)), text: S.phase === 'check' || S.phase === 'reveal' ? g.text : '' };
}
function from(t) { S.sk++; S.stopped = false; A.currentTime = t; play(); }
function active() {
  if (S.local) return S.teams.map((_, i) => i);
  const on = {}; Object.keys(S.players).forEach(k => { on[S.players[k].team] = 1; });
  return Object.keys(on).map(Number);
}
const open = () => active().filter(i => S.out.indexOf(i) < 0);
function points() {
  if (S.kind === 'palabra') return Math.max(50, Math.round((100 - 50 * (1 - Math.max(0, S.limit - 1500 - Date.now()) / (WORD_S * 1000))) / 5) * 5);
  return S.kind === 'segundo' ? LPTS[S.level] : Math.max(50, Math.round((100 - A.currentTime * 50 / 29) / 5) * 5);
}
/* ---------- cuatro opciones ---------- */
// Cada pantalla cuenta desde que le empieza a sonar: una conexión lenta no quita puntos.
const optPts = ms => Math.max(40, Math.round(200 - 160 * ms / (OPT_S * 1000)));
// Tres respuestas falsas que podrían ser: mismo estilo, época parecida y, a veces, del mismo artista.
function fakes(s) {
  const me = BYID[s.id] || { c: [], y: s.y, lv: '1' }, who = x => norm(x.a.split(/, | y | & /)[0]), used = [me.id || 0], out = [], ts = [s.t];
  const ok = x => used.indexOf(x.id) < 0 && !!x.film === !!s.film && !ts.some(t => titleOk(t, x.t) || titleOk(x.t, t));
  const add = x => { used.push(x.id); ts.push(x.t); out.push({ t: x.t, a: x.a }); };
  const pick = (f, n, alone) => { for (const x of shuffle(DB.filter(f))) { if (n <= 0 || out.length > 2) return; if (ok(x) && (!alone || (who(x) !== who(s) && !out.some(o => who(o) === who(x))))) { add(x); n--; } } };
  const near = (x, d) => !s.y || (x.y && Math.abs(x.y - s.y) <= d), kin = x => x.c.some(c => me.c.indexOf(c) >= 0), known = x => x.lv !== '0' || me.lv === '0';
  if (Math.random() < 0.5) pick(x => who(x) === who(s) && known(x), 1);
  pick(x => kin(x) && known(x) && near(x, 6), 3, 1);
  pick(x => kin(x) && near(x, 15), 3, 1);
  pick(x => known(x) && near(x, 15), 3, 1);
  pick(() => true, 3, 1);
  return out;
}
function withOpts(s) {
  const good = { t: s.t, a: s.a, ok: 1 }, o = shuffle([good].concat(fakes(s)));
  return { opts: o.map(x => ({ t: x.t, a: x.a })), okI: o.indexOf(good) };
}
// La buena no viaja hasta el final.
function optPub() {
  if (S.kind !== 'opciones' || !S.song || !S.song.opts) return null;
  const end = S.phase === 'reveal', done = {};
  Object.keys(S.ans).forEach(t => { done[t] = S.ans[t].name; });
  return { L: S.song.opts, done, k: S.sk0, ok: end ? S.song.okI : -1, res: end ? S.res : null, minus: S.minus };
}
const optTeams = () => S.local ? [S.turn] : active();
function pickOpt(m, pl, team) {
  if (S.phase !== 'opts' || m.q !== S.sk0 || S.ans[team] || optTeams().indexOf(team) < 0 || !S.song.opts[m.i]) return;
  const el = Date.now() - S.optT, ms = Math.min(el, Math.max(el - 8000, 0, Number(m.ms) || 0));
  S.ans[team] = { i: m.i, ms, name: pl ? pl.name : S.teams[team].name };
  if (optTeams().every(t => S.ans[t])) optEnd(); else { beep([740]); sync(); }
}
function optEnd() {
  const r = Object.keys(S.ans).map(t => Object.assign({ team: +t, ok: S.ans[t].i === S.song.okI }, S.ans[t])).sort((a, b) => b.ok - a.ok || a.ms - b.ms);
  r.forEach((x, n) => {
    x.first = x.ok && n === 0 && optTeams().length > 1;
    x.p = x.ok ? optPts(x.ms) + (x.first ? 50 : 0) : S.minus ? -50 : 0;
    S.teams[x.team].score = Math.max(0, S.teams[x.team].score + x.p);
  });
  S.res = r; beep(r.length && r[0].ok ? [660, 880, 1320] : [220, 160]); reveal();
}
async function buildQueue() {
  await loadDb();
  const names = cfg.artists.split(/[,\n]/).map(x => x.trim()).filter(Boolean).slice(0, 12);
  const own = [];
  for (const r of await Promise.all(names.map(byArtist))) own.push.apply(own, r);
  if (names.length && !own.length) toast('No he encontrado canciones de esos artistas');
  const seen = {}; store.get('seen', []).forEach(k => { seen[k] = 1; });
  const fresh = a => shuffle(a.filter(s => !seen[skey(s)])).concat(shuffle(a.filter(s => seen[skey(s)])));
  // Turnos entre categorías, para que las grandes no se coman a las pequeñas, y sin repetir artista seguido.
  const pools = choose(), cats = Object.keys(pools).filter(c => pools[c].length), out = [], used = {}, last = [];
  cats.forEach(c => { pools[c] = fresh(pools[c]); });
  const mine = fresh(own);
  while (out.length < 150 && (cats.length || mine.length)) {
    if (mine.length) out.push(mine.shift());        // los artistas pedidos a mano deben notarse
    shuffle(cats);
    for (let i = 0; i < cats.length; i++) {
      const p = pools[cats[i]]; let k = p.findIndex(s => last.indexOf(s.a) < 0); if (k < 0) k = 0;
      const s = p.splice(k, 1)[0]; if (!p.length) cats.splice(i--, 1);
      if (!s || used[s.t]) continue;
      used[s.t] = 1; out.push({ id: s.id, t: s.t, a: s.a, y: s.y, film: s.film }); last.push(s.a); if (last.length > 12) last.shift();
    }
  }
  return out;
}
const skey = s => s.id || s.t + '|' + s.a;
let ahead = null;
const gapOf = s => GAPS[s.id];
const ORDER = ['clasico', 'huecos', 'palabra', 'segundo'];
const kindOf = n => S.kindCfg === 'mezcla' ? ORDER[(n - 1) % ORDER.length] : S.kindCfg;
// Una palabra que no haya salido hace poco, con una canción conocida de ejemplo ya lista para sonar.
async function findWord() {
  const pool = WORDS.filter(x => cfg.wlang === 'todas' || x.lang === 'es'), old = store.get('seenw', []).slice(-Math.floor(pool.length * 0.7));
  for (const x of shuffle(pool.filter(y => old.indexOf(y.w) < 0)).slice(0, 4)) {
    for (const e of shuffle(x.ex.filter(y => BYID[y[0]])).sort((a, b) => (b[1] !== undefined) - (a[1] !== undefined)).slice(0, 3)) {
      const s = BYID[e[0]], r2 = await resolve(s); if (!r2) continue;
      warm(x.w);
      return Object.assign({ kind: 'palabra', word: x.w, wlang: x.lang, at: Math.min(20, e[1] || 0), id: s.id, t: s.t, a: s.a, y: s.y }, r2);
    }
  }
  return null;
}
async function findNext(round) {
  let net2 = 0;
  if (kindOf(round) === 'palabra') { const w = await findWord(); if (w) return w; }
  while (S && S.queue.length) {
    let kind = kindOf(round), i = 0;
    if (kind === 'huecos') { i = S.queue.findIndex(gapOf); if (i < 0) { i = 0; kind = 'clasico'; } }
    const s = S.queue.splice(i, 1)[0];
    try { const r = kind === 'huecos' ? await resolveGap(s.id, gapOf(s)) : await resolve(s); net2 = 0; if (r) return Object.assign({ kind }, s, r, kind === 'opciones' ? withOpts(s) : {}); }
    catch (e) { S.queue.push(s); if (++net2 >= 3) throw e; }
  }
  return null;
}
async function nextRound() {
  if (busy) return; busy = true;
  const game = S;
  if (S.phase !== 'loading') { S.phase = 'loading'; S.error = ''; A.pause(); sync(); }
  let song = null, err = '';
  try {
    if (!S.queue.length && !ahead) S.queue = await buildQueue();
    // las direcciones de Deezer caducan: la precargada solo vale unos minutos
    const pre = ahead; ahead = null;
    if (pre && Date.now() - pre.at < 480000) song = await pre.p;
    if (!song) song = await findNext(S.round + 1);
    if (!song) err = 'No quedan canciones. Elige más estilos.';
  } catch (e) { err = 'No llego a la música. Comprueba la conexión a internet.'; }
  busy = false;
  if (S !== game) return;
  if (err) { S.error = err; sync(); return; }
  S.song = song; S.round++; S.phase = 'play'; S.level = 0; S.buzz = null; S.out = []; S.claim = {}; S.stopped = false; S.limit = 0; S.needTap = false; S.last = null;
  S.kind = song.kind; S.rb = false; S.nobody = false; S.gain = null; S.tried = []; S.val = 100;
  if (S.kind !== S.kindCfg && S.kindCfg === 'huecos') toast('No quedan canciones con huecos en esos estilos: ronda clásica');
  S.word = song.word || ''; S.wlang = song.wlang || 'es'; S.heard = ''; S.note = ''; S.guess = null; S.sample = false;
  const on = active(); S.turn = on.length ? on[S.turnN++ % on.length] : 0;
  if (S.kind === 'palabra') {
    const sw = store.get('seenw', []); sw.push(S.word); store.set('seenw', sw.slice(-400));
    S.phase = 'word'; S.limit = Date.now() + WORD_S * 1000 + 1500; A.pause(); beep([523, 784]); keepAwake(); sync();
  } else {
    const seen = store.get('seen', []); seen.push(skey(song)); store.set('seen', seen.slice(-4000));
    A.src = song.url; from(0); keepAwake();
    if (S.kind === 'opciones') { S.phase = 'opts'; S.ans = {}; S.res = null; S.sk0 = S.sk; S.optT = Date.now(); S.limit = S.optT + OPT_S * 1000 + 2500; }
    sync();
  }
  const p = findNext(S.round + 1); p.catch(() => {}); ahead = { p, at: Date.now() };
}
A.addEventListener('error', () => {
  if (role !== 'host' || !S || (S.phase !== 'play' && S.phase !== 'opts') || !S.song || A.src.indexOf('data:') === 0) return;
  S.round--; S.fails = (S.fails || 0) + 1;
  if (S.fails > 4) { S.phase = 'loading'; S.error = 'Las canciones no cargan. Comprueba la conexión a internet.'; S.fails = 0; sync(); }
  else nextRound();
});
A.addEventListener('playing', () => { if (S) S.fails = 0; });
function resume() {
  S.buzz = null; S.phase = 'play';
  if (S.stopped) S.limit = Date.now() + 12000; else play();
  sync();
}
function reveal() {
  S.phase = 'reveal'; S.buzz = null; S.limit = 0;
  if (S.kind === 'palabra') {
    if (S.song.url) { if (A.src !== S.song.url) A.src = S.song.url; from(S.song.at || 0); } else A.pause();
  } else from(S.kind === 'huecos' ? S.song.gap.a : 0);
  sync();
}
/* ---------- palabra ---------- */
let asking = '', askAt = 0, want = false;
function sang(song, sure) {
  const i = S.buzz.team, p = S.buzz.pts;
  S.teams[i].score += p; S.gain = { team: i, p }; S.sample = false; beep([660, 880, 1320]);
  if (song && song.id) S.sung.push(song.id);
  const r = S.round, g = S; S.phase = 'wok'; S.limit = 0;
  if (!song) { S.song = { t: '', a: '', y: 0, url: '' }; reveal(); return; }
  sync();
  resolve(song).catch(() => null).then(x => { if (S !== g || S.round !== r || S.phase !== 'wok') return; S.song = Object.assign({ at: 0 }, song, x || { url: '' }); reveal(); });
}
function missed() {
  S.out.push(S.buzz.team); S.buzz = null; S.guess = null; S.heard = ''; S.note = ''; beep([220, 160]);
  if (open().length) { S.phase = 'word'; S.rb = true; S.limit = Date.now() + AGAIN_S * 1000 + 1500; sync(); } else { S.nobody = true; S.sample = true; reveal(); }
}
// Busca a qué canción pertenece lo cantado. Con final=true, si no está claro, deciden los rivales.
async function identify(final) {
  const g = S, r = S.round, team = S.buzz.team, text = S.heard, key = r + '|' + team + '|' + text + '|' + !!final;
  if (key === asking) return;
  asking = key; want = false; askAt = Date.now();
  if (final) { S.phase = 'wjudge'; S.limit = 0; S.guess = { wait: 1 }; sync(); }
  const ok = says(text, S.word), x = ok ? await guess(text, S.word).catch(() => null) : null;
  if (S !== g || S.round !== r || !S.buzz || S.buzz.team !== team || ['wsing', 'wjudge'].indexOf(S.phase) < 0) return;
  const song = x && BYID[x.id];
  if (song && x.sure) {
    if (S.sung.indexOf(song.id) < 0) { sang(song); return; }
    S.note = `«${song.t}» ya ha salido en esta partida. ¡Otra!`;
    if (S.phase === 'wjudge' || final) { S.phase = 'wsing'; S.limit = Date.now() + AGAIN_S * 1000 + 1500; }
    S.heard = ''; S.guess = null; S.cut = (S.cut || 0) + 1; sync(); return;
  }
  if (S.phase === 'wjudge') { S.guess = { ok, t: song && x.run >= 2.5 ? song.t : '', a: song && x.run >= 2.5 ? song.a : '', id: song && x.run >= 2.5 ? song.id : 0 }; sync(); }
}
// «Es tal canción»: la buscamos entre las que llevan la palabra.
async function byTitle(t) {
  const g = S, r = S.round, hit = (await withWord(S.word).catch(() => [])).map(x => BYID[x[0]]).filter(s => s && titleOk(t, s.t))[0];
  if (S !== g || S.round !== r || S.phase !== 'wjudge') return;
  if (hit && S.sung.indexOf(hit.id) >= 0) S.note = `«${hit.t}» ya ha salido en esta partida`;
  else if (hit) { S.note = `Comprobado: «${hit.t}», de ${hit.a}, lleva la palabra`; S.guess = { ok: true, t: hit.t, a: hit.a, id: hit.id }; }
  else S.note = `No encuentro «${t}» con esa palabra en mi catálogo. Decidid vosotros.`;
  sync();
}
function award(title, artist) {
  const i = S.buzz.team, pts = S.buzz.pts;
  if (title && S.claim.title === undefined) { S.claim.title = i; S.teams[i].score += pts; }
  if (artist && S.claim.artist === undefined) { S.claim.artist = i; S.teams[i].score += pts; }
  beep(title || artist ? [660, 880, 1320] : [220, 160]);
}
const PHONE_OK = ['join', 'start', 'buzz', 'answer', 'more', 'pass', 'next', 'show', 'judge', 'unbuzz', 'lobby', 'rebote', 'check', 'grade', 'heard', 'sung', 'wgrade', 'wtitle', 'pick'];
function fromPhone(m) {
  if (!S || !m || PHONE_OK.indexOf(m.a) < 0 || typeof m.id !== 'string' || m.id.length > 24) return;
  if (m.id === 'tv' && !P) return;
  if (m.a === 'join') {
    const t = Number(m.team);
    if (!S.teams[t] || (!S.players[m.id] && Object.keys(S.players).length >= 30)) return;
    const name = String(m.name || '').slice(0, 14), old = S.players[m.id];
    if (old && old.name === name && old.team === t) return;
    S.players[m.id] = { name, team: t };
    if (!old) beep([520, 780]);
    sync(); return;
  }
  const pl = S.players[m.id];
  if (pl) act(m, pl, m.id);
}
function act(m, pl, id) {
  const team = pl ? pl.team : m.team;
  switch (m.a) {
    case 'start':
      if ((S.phase !== 'lobby' && S.phase !== 'loading') || S.editing) return;
      if (!S.local && !active().length) { toast('Falta que se una algún móvil'); return; }
      nextRound(); return;
    case 'heard':
      if (S.phase !== 'wsing' || S.buzz.id !== (id || '')) return;
      S.heard = String(m.t || '').slice(-400); S.note = '';
      want = toks(S.heard).length >= 5 && says(S.heard, S.word);
      sync(); return;
    case 'sung': if (S.phase === 'wsing') identify(true); return;
    case 'wgrade': if (S.phase === 'wjudge') { if (m.v) sang(S.guess && S.guess.id ? BYID[S.guess.id] : null); else missed(); } return;
    case 'wtitle': if (S.phase === 'wjudge' && toks(m.t).length) byTitle(String(m.t).slice(0, 80)); return;
    case 'buzz':
      if (S.phase === 'word' && S.out.indexOf(team) < 0 && S.teams[team]) {
        S.buzz = { team, name: pl ? pl.name : '', id: id || '', pts: points() };
        S.phase = 'wsing'; S.limit = Date.now() + SING_S * 1000 + 1500; S.heard = ''; S.note = ''; S.guess = null; beep([880, 1175]); sync(); return;
      }
      if (S.phase !== 'play' || S.kind === 'huecos' || S.out.indexOf(team) >= 0 || !S.teams[team]) return;
      S.buzz = { team, name: pl ? pl.name : '', id: id || '', pts: points() };
      A.pause(); S.phase = 'buzz'; S.limit = Date.now() + ANSWER_S * 1000 + 1500;
      beep([880, 1175]); sync(); return;
    case 'answer': {
      if (S.phase !== 'buzz' || S.buzz.id !== id) return;
      const t = S.claim.title === undefined && titleOk(String(m.t || '').slice(0, 120), S.song.t);
      const a = S.claim.artist === undefined && artistOk(String(m.r || '').slice(0, 120), S.song.a);
      award(t, a); S.out.push(team);
      S.last = { team, t: String(m.t || '').slice(0, 60), r: String(m.r || '').slice(0, 60) };
      if ((S.claim.title !== undefined && S.claim.artist !== undefined) || !open().length) reveal(); else { S.rb = true; resume(); }
      return;
    }
    case 'rebote':
      if (S.phase === 'buzz' && S.answer === 'voz') {
        S.out.push(S.buzz.team); beep([220, 160]);
        if (open().length) { S.rb = true; resume(); } else reveal();
      } else if (S.phase === 'sing') {
        S.tried.push(S.turn); beep([220, 160]);
        const next = active().filter(i => S.tried.indexOf(i) < 0);
        // el rebote vale la mitad
        if (next.length) { S.turn = next[0]; S.val = 50; S.rb = true; sync(); } else { S.nobody = true; check(); }
      }
      return;
    case 'check': if (S.phase === 'sing') check(); return;
    case 'grade': {
      if (S.phase !== 'check' || S.nobody) return;
      const p = m.v === 2 ? S.val : m.v === 1 ? S.val / 2 : 0;
      S.teams[S.turn].score += p; S.gain = { team: S.turn, p }; beep(p ? [660, 880, 1320] : [220, 160]); reveal(); return;
    }
    case 'unbuzz': if (S.phase === 'buzz' && S.answer === 'voz') resume(); return;
    case 'show': if (S.phase === 'buzz' && S.answer === 'voz') { S.phase = 'judge'; S.limit = 0; sync(); } return;
    case 'judge': if (S.phase === 'judge') { award(!!m.t, !!m.r); reveal(); } return;
    case 'pass':
      if ((S.phase !== 'play' && S.phase !== 'word') || S.out.indexOf(team) >= 0) return;
      S.out.push(team); if (!open().length) { S.nobody = S.sample = S.kind === 'palabra'; reveal(); } else sync(); return;
    case 'pick': pickOpt(m, pl, S.local ? S.turn : team); return;
    case 'giveup': if (S.phase === 'opts') { optEnd(); return; }
      if (S.phase === 'play' || S.phase === 'word') { S.nobody = S.sample = S.kind === 'palabra'; reveal(); } return;
    case 'more':
      if (S.phase !== 'play' || S.kind !== 'segundo' || !S.stopped) return;
      if (S.level >= LEVELS.length - 1) { reveal(); return; }
      S.level++; S.limit = 0; from(0); sync(); return;
    case 'next':
      if (S.phase !== 'reveal' && !(S.phase === 'check' && S.nobody)) return;
      if (S.round >= S.rounds) { S.phase = 'end'; A.pause(); beep([523, 659, 784, 1047]); sync(); } else nextRound();
      return;
    case 'lobby':
      if (S.phase !== 'end') return;
      edit(); return;
  }
}
function check() { S.phase = 'check'; S.limit = 0; from(S.song.gap.a); sync(); }
setInterval(() => {
  if (role === 'phone') { tickPhone(); return; }
  if (role !== 'host' || !S) return;
  const now = Date.now();
  if (S.phase === 'play') {
    if (S.kind === 'huecos') { if (A.currentTime >= top() || A.ended) { A.pause(); S.phase = 'sing'; sync(); } }
    else if (!S.stopped && (A.currentTime >= top() || A.ended)) {
      A.pause(); S.stopped = true; S.limit = now + 12000; sync();
    } else if (S.stopped && now > S.limit) {
      if (S.kind === 'segundo' && S.level < LEVELS.length - 1) act({ a: 'more' }); else reveal();
    }
  } else if (S.phase === 'buzz' && S.limit && now > S.limit) { if (S.answer === 'voz') act({ a: 'rebote' }); else act({ a: 'answer' }, { team: S.buzz.team }, S.buzz.id); }
  else if ((S.phase === 'word' || S.phase === 'opts') && now > S.limit) act({ a: 'giveup' });
  else if (S.phase === 'wsing' && now > S.limit) act({ a: 'sung' });
  else if (S.phase === 'wsing' && want && now - askAt > 1500) identify(false);
  else if (S.phase === 'check' && !S.stopped && (A.currentTime >= top() || A.ended)) { A.pause(); S.stopped = true; sync(); }
  if (S.limit) dead = S.limit - 1500;
  tickCount(); tickLyr(); tickMic(); tickOpt();
  const pts = $('#pts'), vin = $('#vinyl'), left = $('#left');
  if (pts && (S.phase === 'play' || S.phase === 'word')) pts.textContent = points();
  if (vin) { vin.classList.toggle('spin', !A.paused); vin.style.setProperty('--p', (302 * (1 - Math.min(1, A.currentTime / 29.5))).toFixed(1)); }
  if (left) left.textContent = S.limit ? Math.max(0, Math.ceil((S.limit - (S.phase === 'buzz' ? 1500 : 0) - now) / 1000)) : '';
}, 60);

/* ---------- vistas ---------- */
const btn = (a, txt, cls, extra) => `<button class="b ${cls || ''}" data-a='${esc(JSON.stringify(typeof a === 'string' ? { a } : a))}' ${extra || ''}>${txt}</button>`;
const KINDS = { clasico: ['Clásico', 'Suena la canción. Cuanto antes pulses, más puntos.'], opciones: ['Cuatro opciones', 'Suena en cada móvil y elegís entre cuatro. Cuanto antes acertéis, más puntos.'], huecos: ['Huecos', 'Sale la letra, se corta la música y os toca cantar lo que falta.'], palabra: ['Palabra', 'Sale una palabra y cantáis una canción que la lleve. El móvil escucha y la reconoce.'], segundo: ['Un segundo', 'Suena 1 segundo, luego 2, 5, 10… Acierta con lo mínimo.'], mezcla: ['Mezcla', 'Clásico, Huecos, Palabra y Un segundo, uno detrás de otro.'] };
const ICON = {
  opciones: '<rect x="5" y="8" width="16" height="13" rx="3"/><rect x="27" y="8" width="16" height="13" rx="3" class="f"/><rect x="5" y="28" width="16" height="13" rx="3"/><rect x="27" y="28" width="16" height="13" rx="3"/>',
  clasico: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="11"/><circle cx="24" cy="24" r="3" class="f"/>',
  huecos: '<path d="M6 12h36M6 24h10M36 24h6M6 36h24"/><path d="M20 24h12" class="k"/>',
  segundo: '<circle cx="24" cy="27" r="16"/><path d="M24 27v-9M19 5h10M37 12l3 3"/>',
  palabra: '<rect x="17" y="4" width="14" height="25" rx="7"/><path d="M9 22c0 9 6 15 15 15s15-6 15-15M24 37v7"/>',
  mezcla: '<path d="M5 14h9c10 0 10 20 20 20h9M5 34h9c4 0 6-3 8-7M26 20c2-3 4-6 8-6h9M37 8l6 6-6 6M37 28l6 6-6 6"/>'
};
const icon = k => `<svg class="ico" viewBox="0 0 48 48" aria-hidden="true">${ICON[k]}</svg>`;
// Guirnalda de farolillos: en partida, uno por ronda, y se van encendiendo.
const garland = (n, lit) => `<div class="gar ${n > 12 ? 'many' : ''}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < lit ? 'lit' : ''}${i === lit - 1 ? ' now' : ''}"><svg viewBox="0 0 100 30" preserveAspectRatio="none"><path d="M0 2Q50 38 100 2"/></svg><b></b></i>`).join('')}</div>`;
const confetti = () => `<div class="conf" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${COLORS[i % 6]};animation-delay:${((i * 13) % 30) / 10}s;animation-duration:${3 + (i % 5) * 0.5}s"></i>`).join('')}</div>`;
const vinyl = (color, inner) => `<div id="vinyl" class="vinyl" style="--c:${color || 'var(--cream)'}"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48"/><circle class="go" cx="50" cy="50" r="48"/></svg><div class="disc"></div><div class="label">${inner || ''}</div></div>`;
const scores = (s, edit) => { const top = Math.max.apply(null, s.teams.map(t => t.score)); return `<ol class="scores">${s.teams.map((t, i) => `<li style="--c:${t.color}" class="${s.out && s.out.indexOf(i) >= 0 && ['play', 'buzz', 'judge'].indexOf(s.phase) >= 0 ? 'isout' : ''} ${s.buzz && s.buzz.team === i || (s.kind === 'huecos' && s.turn === i && SELF.indexOf(s.phase) >= 0) ? 'isbuzz' : ''} ${top && t.score === top ? 'lead1' : ''}"><span>${esc(t.name)}</span><b>${t.score}</b>${edit ? `<i>${btn({ a: 'adj', i, d: -50 }, '−50', 'mini', `aria-label="Quitar 50 a ${esc(t.name)}"`)}${btn({ a: 'adj', i, d: 50 }, '+50', 'mini', `aria-label="Sumar 50 a ${esc(t.name)}"`)}</i>` : ''}</li>`).join('')}</ol>`; };
const second = s => (s.film || (s.song && s.song.film)) ? 'Película' : 'Artista';

function vHome() {
  const g = store.get('game', null);   // sin S: aquí no hay partida en marcha
  return `${garland(11, 11)}<main class="home front"><div class="sign"><h1>Verbena</h1><p class="lead">El juego de canciones para jugar en familia</p></div>
  <div class="stack">
  ${g && g.phase !== 'lobby' && g.phase !== 'end' ? btn('resume', `Continuar la partida<small>Ronda ${g.round} de ${g.rounds}</small>`, 'line') : ''}
  ${btn({ a: 'setup', local: false }, 'Crear partida en la tele<small>La música suena aquí y cada móvil es un pulsador</small>', 'red')}
  ${btn('goJoin', 'Unirme con mi móvil<small>Con el código de la sala</small>', 'green')}
  ${btn({ a: 'setup', local: false, phones: true }, 'Cada uno con su móvil, sin tele<small>También a distancia: la música suena en todos</small>', 'yellow')}
  ${btn({ a: 'setup', local: true }, 'Jugar con un solo móvil<small>En el centro de la mesa, un botón por equipo</small>', 'line')}
  </div>${vinyl('var(--yellow)')}</main>`;
}
function vSetup() {
  const opt = (k, v, t, d) => btn({ a: 'set', k, v }, t + (d ? `<small>${d}</small>` : ''), 'opt ' + (cfg[k] === v ? 'on' : ''), `aria-pressed="${cfg[k] === v}"`);
  return `<main class="setup"><header>${S && S.editing ? btn('cancelEdit', 'Volver', 'mini') : btn('home', 'Volver', 'mini')}<h2>${S && S.editing && !S.local ? `Ajustes de la sala ${esc(S.code)}` : cfg.local ? 'Un solo móvil' : cfg.phones ? 'Cada uno con su móvil' : 'Partida en la tele'}</h2></header>
  <section><h3>Equipos</h3><div class="teams">${cfg.teams.map((n, i) => `<label style="--c:${COLORS[i]}"><input data-team="${i}" maxlength="14" value="${esc(n)}" aria-label="Nombre del equipo ${i + 1}"></label>`).join('')}</div>
  <div class="row">${cfg.teams.length < 6 ? btn('addTeam', 'Añadir equipo', 'mini') : ''}${cfg.teams.length > (cfg.local ? 1 : 2) ? btn('delTeam', 'Quitar el último', 'mini') : ''}</div></section>
  <section><h3>Modo</h3><div class="opts modes">${Object.keys(KINDS).map(k => opt('kind', k, icon(k) + KINDS[k][0], KINDS[k][1])).join('')}</div>${cfg.kind === 'palabra' || cfg.kind === 'mezcla' ? `<h4>Palabras del modo Palabra</h4><div class="opts">${opt('wlang', 'es', 'En español')}${opt('wlang', 'todas', 'También en inglés')}</div>` : ''}</section>
  ${cfg.kind === 'opciones' ? `<section><h3>Si alguien falla</h3><div class="opts">${opt('minus', 0, 'No pasa nada', 'Solo se queda sin puntos')}${opt('minus', 1, 'Pierde 50 puntos', 'Para que nadie pulse a boleo')}</div></section>` : cfg.local ? '' : `<section><h3>Cómo se responde</h3><div class="opts">${opt('answer', 'texto', 'Escribiendo', 'El móvil corrige solo y perdona erratas')}${opt('answer', 'voz', 'En voz alta', 'Los rivales dicen si está bien')}</div></section>
  ${cfg.phones ? '' : `<section><h3>Dónde suena</h3><div class="opts">${opt('sound', 'tele', 'Solo en la tele', 'Para jugar todos en el mismo salón')}${opt('sound', 'todos', 'También en los móviles', 'Para jugar a distancia, con una llamada abierta para oíros')}</div></section>`}`}
  <section><h3>Música</h3><p class="lead count2">${DB ? `<b>${count().toLocaleString('es')}</b> canciones con estos ajustes` : 'Cargando el catálogo…'}</p>
  <div class="opts">${opt('level', 'hits', 'Las más conocidas', 'Para jugar todos')}${opt('level', 'medias', 'Nivel intermedio', 'Añade éxitos menos evidentes')}${opt('level', 'todas', 'Todo el catálogo', 'Para muy melómanos')}</div>
  <h4>Años</h4><div class="chips">${ERAS.map(e => btn({ a: 'era', f: e[1], t: e[2] }, e[0], 'chip ' + (cfg.from === e[1] && cfg.to === e[2] ? 'on' : ''), `aria-pressed="${cfg.from === e[1] && cfg.to === e[2]}"`)).join('')}</div>
  <div class="years"><label class="field">Desde<input type="number" inputmode="numeric" data-year="from" min="1920" max="2030" value="${cfg.from || ''}" placeholder="1985"></label><label class="field">Hasta<input type="number" inputmode="numeric" data-year="to" min="1920" max="2030" value="${cfg.to || ''}" placeholder="1992"></label></div>
  <div class="allc"><h4>Estilos: ${CATS.filter(c => cfg.cats.indexOf(c.id) >= 0).length} de ${CATS.length}</h4><div class="row">${CATS.every(c => cfg.cats.indexOf(c.id) >= 0) ? '' : btn({ a: 'allCats', on: 1 }, 'Marcar todos', 'yellow')}${cfg.cats.length ? btn({ a: 'allCats', on: 0 }, 'Desmarcar todos', 'line') : ''}</div></div>
  ${GROUPS.map(g => `<h4>${g[1]}</h4><div class="chips">${CATS.filter(c => c.g === g[0]).map(c => btn({ a: 'cat', id: c.id }, c.name, 'chip ' + (cfg.cats.indexOf(c.id) >= 0 ? 'on' : ''), `aria-pressed="${cfg.cats.indexOf(c.id) >= 0}"`)).join('')}</div>`).join('')}
  <label class="field">Vuestros artistas (opcional, separados por comas)<input data-cfg="artists" value="${esc(cfg.artists)}" placeholder="Camela, Estopa, Vetusta Morla" maxlength="300"></label></section>
  <section><h3>Rondas</h3><div class="opts three">${[5, 10, 20].map(n => opt('rounds', n, String(n))).join('')}</div></section>
  ${btn('create', busy ? 'Abriendo la sala…' : S && S.editing && !S.local ? 'Guardar y volver a la sala' : cfg.local ? 'Empezar' : 'Abrir sala', 'red big', busy ? 'disabled' : '')}</main>`;
}
function qr(url) { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
const joinUrl = code => location.origin + location.pathname + (location.search || '') + '#' + code;
const SELF = ['play', 'opts', 'buzz', 'judge', 'sing', 'check', 'word', 'wsing', 'wjudge', 'wok'];
function vHost() {
  if (S.editing) return vSetup();
  if (S.selfJoin) { got = pub(); return joinForm(got); }
  if (S.players.tv && SELF.indexOf(S.phase) >= 0) { got = pub(); return vPhone(); }
  if (S.phase === 'lobby') {
    const n = Object.keys(S.players).length;
    return `${garland(S.teams.length * 2 + 3, n ? 99 : 0)}<main class="lobby"><div class="ticket"><div class="qr">${qr(joinUrl(S.code))}</div><div class="side"><p class="lead">Apunta con la cámara del móvil, o entra en<br><b>${esc((location.host + location.pathname).replace(/\/$/, ''))}</b><br>y escribe este código</p><p class="code">${esc(S.code)}</p></div></div>
    <div class="rosters">${S.teams.map((t, i) => `<div style="--c:${t.color}"><h3>${esc(t.name)}</h3><p>${Object.keys(S.players).filter(k => S.players[k].team === i).map(k => esc(S.players[k].name)).join(', ') || 'Sin nadie todavía'}</p></div>`).join('')}</div>
    <div class="row">${btn('start', n ? 'Empezar' : 'Esperando móviles…', 'red big', n ? '' : 'disabled')}${btn('settings', 'Ajustes', 'line')}${btn('selfJoin', S.players.tv ? 'Cambiar mi equipo' : 'Jugar también desde aquí', 'line')}${navigator.share ? btn('share', 'Enviar enlace', 'line') : ''}${btn('quit', 'Cerrar sala', 'mini')}</div></main>`;
  }
  const bar = `<header class="bar"><span>Ronda ${S.round} de ${S.rounds}</span>${S.phase === 'end' ? '' : `<span class="kind">${icon(S.kind)}${KINDS[S.kind][0]}</span>`}${S.local ? '' : `<span class="tag">${esc(S.code)}</span>`}${btn('quit', 'Salir', 'mini')}</header>`;
  let mid = ''; const v = S.kind === 'huecos' ? pub() : null;
  if (S.phase === 'loading') mid = S.error ? `<h2>${esc(S.error)}</h2><div class="row">${btn('start', 'Reintentar', 'red')}</div>` : `${vinyl()}<h2>Poniendo el disco…</h2>`;
  else if (S.kind === 'palabra' && SELF.indexOf(S.phase) >= 0) mid = wordView(pub(), null);
  else if (v && SELF.indexOf(S.phase) >= 0) mid = gapView(v, null);
  else if (S.phase === 'opts') mid = optView(pub(), S.local ? S.turn : null);
  else if (S.phase === 'play') {
    const lab = `<b id="pts">${points()}</b><small>puntos</small>`;
    const seg = S.kind === 'segundo' ? `<div class="levels">${LEVELS.map((l, i) => `<span class="${i === S.level ? 'on' : i < S.level ? 'past' : ''}">${l === 29 ? 30 : l} s</span>`).join('')}</div>` : '';
    mid = `${vinyl('', lab)}${seg}<h2>${S.needTap ? btn('tap', 'Toca para que suene', 'yellow') : S.stopped ? `¿Nadie? <span id="left"></span>` : S.rb ? rebound(S) : '¿Qué canción es?'}</h2>${doneLine(S)}
    <div class="row">${S.kind === 'segundo' && S.stopped && S.level < 4 ? btn('more', `Más: ${LEVELS[S.level + 1] === 29 ? 30 : LEVELS[S.level + 1]} segundos`, 'yellow') : ''}${btn('giveup', 'Nos rendimos', 'mini')}</div>
    ${S.local ? `<div class="buzzers n${S.teams.length}">${S.teams.map((t, i) => btn({ a: 'buzz', team: i }, esc(t.name), 'buzz', `style="--c:${t.color}"`)).join('')}</div>` : ''}`;
  } else if (S.phase === 'buzz') {
    const t = S.teams[S.buzz.team];
    mid = `${vinyl(t.color, `<b>${S.buzz.pts}</b><small>puntos</small>`)}<h2 class="who" style="--c:${t.color}">${esc(S.buzz.name || t.name)}</h2>
    ${S.answer === 'texto' ? `<p class="lead">está escribiendo… <b id="left"></b></p>` : `<p class="lead">¡Dilo en voz alta! Título y ${second(S).toLowerCase()} <b id="left"></b></p><div class="row">${btn('show', 'Ver respuesta', 'yellow')}${btn('rebote', 'No la sabe: rebote', 'line')}${btn('unbuzz', 'Sin querer, que siga', 'mini')}</div>`}`;
  } else if (S.phase === 'judge') mid = `${songCard(S.song)}<h3 style="color:${S.teams[S.buzz.team].color}">¿Qué ha acertado ${esc(S.buzz.name || S.teams[S.buzz.team].name)}?</h3>${judgeBtns(S)}`;
  else if (S.phase === 'reveal') mid = `${S.kind === 'palabra' ? wordTop(pub()) : ''}${songCard(S.song)}${S.kind === 'opciones' ? optRes(S, S.res) : v || S.kind === 'palabra' ? gained(S) : doneLine(S, 1)}${S.last ? `<p class="lead">${esc(S.teams[S.last.team].name)} ha escrito: «${esc([S.last.t, S.last.r].filter(Boolean).join(', ') || 'nada')}»</p>` : ''}<div class="row">${btn('next', S.round >= S.rounds ? 'Ver el resultado' : 'Siguiente canción', 'red big')}</div>`;
  else if (S.phase === 'end') {
    const o = S.teams.slice().sort((a, b) => b.score - a.score), tie = o[1] && o[0].score === o[1].score;
    const top = Math.max(1, o[0].score);
    mid = `<h1 class="win" style="--c:${tie ? 'var(--cream)' : o[0].color}">${tie ? '¡Empate!' : 'Ganan ' + esc(o[0].name)}</h1><ol class="podium">${o.map(t => `<li style="--c:${t.color}"><b>${t.score}</b><i style="height:calc((100% - 120px) * ${(0.06 + 0.94 * t.score / top).toFixed(2)})"></i><span>${esc(t.name)}</span></li>`).join('')}</ol><div class="row">${btn('settings', 'Otra partida', 'red big')}${btn('quit', 'Terminar', 'mini')}</div>`;
  }
  return `${garland(S.rounds, S.phase === 'end' ? S.rounds : S.round)}${S.phase === 'end' ? confetti() : ''}<main class="stage k-${S.kind} ${S.local ? 'islocal' : ''} ph-${S.phase}">${bar}<div class="mid">${mid}</div>${S.phase === 'end' ? '' : scores(S, S.phase === 'reveal')}</main>`;
}
const songCard = s => !s.t ? '<h2>¡Dada por buena!</h2>' : `<div class="song">${s.img && /^https:/.test(s.img) ? `<img src="${esc(s.img)}" alt="" onerror="this.remove()">` : ''}<div><h2>${esc(s.t)}</h2><p>${esc(s.a)}${s.y ? `<small>${s.y}</small>` : ''}</p></div></div>`;
function doneLine(s, full) {
  const who = k => s.claim[k] === undefined ? null : s.teams[s.claim[k]];
  const f = (k, n) => who(k) ? `<span style="--c:${who(k).color}">${n}: ${esc(who(k).name)}</span>` : full ? `<span class="no">${n}: nadie</span>` : '';
  const h = f('title', 'Título') + f('artist', second(s));
  return h ? `<p class="done">${h}</p>` : '';
}
const rebound = s => '¡Rebote! ' + (s.claim.title !== undefined ? `Falta ${second(s) === 'Artista' ? 'el artista' : 'la película'}` : s.claim.artist !== undefined ? 'Falta el título' : 'Os toca a los demás');
const gained = s => s.gain ? `<p class="done"><span style="--c:${s.teams[s.gain.team].color}">${esc(s.teams[s.gain.team].name)}: +${s.gain.p}</span></p>` : '';
const blanks = l => `<span class="gap" aria-label="Faltan ${l.mask.length} palabras">${l.mask.map(n => `<u style="width:${(n * 0.55 + 0.3).toFixed(2)}em"></u>`).join('')}</span>`;
function lyrRows(l, t, end) {
  // el hueco es una línea más, al final
  const rows = l.L.map(x => esc(x[1]) || '♪').concat(l.text ? `<mark>${esc(l.text)}</mark>` : blanks(l)), g = rows.length - 1;
  let c = end ? g : -1;
  if (!end) l.L.forEach((x, i) => { if (x[0] <= t + 0.15) c = i; });
  return [c, [c - 1, c, c + 1].map(i => `<p class="${i === c ? 'now' : ''}">${i < 0 || i > g ? '&nbsp;' : rows[i]}</p>`).join('')];
}
// me: equipo del móvil, o null en la pantalla común
function gapView(s, me) {
  const t = s.teams[s.turn], mine = me === s.turn, solo = me !== null && mine && others(s, me);
  const end = s.phase !== 'play', head = `<p class="lead">${esc(s.song.t)}, ${esc(s.song.a)}</p>`;
  const box = `<div class="lyr" ${end ? '' : 'id="lyr"'}>${end ? lyrRows(s.lyr, 0, 1)[1] : ''}</div>`;
  const who = `<h2 style="color:${t.color}">${s.nobody ? '<span style="color:var(--cream)">Era esto</span>' : s.phase === 'play' ? `Prepárate, ${esc(t.name)}` : s.phase === 'sing' ? `${s.rb ? '¡Rebote! ' : ''}¡Canta, ${esc(t.name)}!` : `¿Lo ha clavado ${esc(t.name)}?`}</h2>`;
  let b = '';
  if (s.phase === 'play' && me === null && S.needTap) b = btn('tap', 'Toca para que suene', 'yellow');
  if (s.phase === 'sing') b = btn('check', 'Comprobar', 'yellow big') + btn('rebote', 'No la sabe: rebote', 'line');
  if (s.phase === 'check') b = s.nobody ? btn('next', s.round >= s.rounds ? 'Ver el resultado' : 'Siguiente canción', 'red big') : solo ? '<p class="lead">Los rivales deciden…</p>'
    : btn({ a: 'grade', v: 2 }, `Clavado, ${s.val}`, 'green') + btn({ a: 'grade', v: 1 }, `Casi, ${s.val / 2}`, 'yellow') + btn({ a: 'grade', v: 0 }, 'No', 'line');
  return `${head}${box}${who}<div class="row">${b}</div>`;
}
const wordTop = s => `<p class="lead">${s.w.sample ? 'Nadie la ha sacado. Por ejemplo, valía esta con' : s.song.t ? 'Lleva la palabra' : 'La palabra era'} <mark>${esc(s.w.w)}</mark></p>`;
const bigWord = (w, small) => `<p class="word ${small ? 'small' : ''}" style="--n:${Math.max(4, w.length)}">${esc(w)}</p>`;
const mark = (t, w) => t.split(/\s+/).map(x => isWord(toks(x).join(''), w) ? `<mark>${esc(x)}</mark>` : esc(x)).join(' ');
function wordView(s, me) {
  const w = s.w, sing = iSing(role === 'host' ? S : got), b = s.buzz, t = b && s.teams[b.team], name = b ? esc(b.name || t.name) : '', alone = me !== null && b && b.team === me && others(s, me);
  if (s.phase === 'word') {
    const out = me !== null && s.out.indexOf(me) >= 0;
    return `<p class="lead">${s.rb ? '¡Rebote! ' : ''}Canta una canción que diga</p>${bigWord(w.w, me !== null)}<p class="count" id="count"></p>` + (me === null
      ? `${role === 'host' && S.local ? `<div class="buzzers n${s.teams.length}">${s.teams.map((x, i) => btn({ a: 'buzz', team: i }, esc(x.name), 'buzz', `style="--c:${x.color}" ${s.out.indexOf(i) >= 0 ? 'disabled' : ''}`)).join('')}</div>` : '<h2>Pulsa quien la tenga</h2>'}<div class="row">${btn('giveup', 'No nos sale ninguna', 'mini')}</div>`
      : out ? '<h2>Ya habéis probado</h2><p class="lead">A ver si a los demás les sale.</p>' : `${btn('buzz', '¡La tengo!', 'bigbuzz')}${btn('pass', 'Pasamos', 'mini')}`);
  }
  const heard = `<p class="heard ${w.heard ? '' : 'empty'}">${w.heard ? mark(w.heard, w.w) : s.phase === 'wsing' ? 'Aquí saldrá lo que se oiga' : 'No se ha oído la letra'}</p>`, note = w.note ? `<p class="lead note">${esc(w.note)}</p>` : '';
  if (s.phase === 'wsing') {
    const why = micErr === 'no' ? 'Este navegador no sabe escuchar. Canta igualmente y que decidan los demás.' : micErr === 'not-allowed' || micErr === 'service-not-allowed' ? 'Falta el permiso del micrófono.' : 'El micrófono se ha parado.';
    return `${bigWord(w.w, 1)}<div class="mic ${sing && micErr ? 'dead' : ''}" style="--c:${t.color}"><i></i><i></i><i></i><i></i><i></i></div><h2>${sing ? '¡Canta!' : `Canta ${name}`}</h2><p class="count" id="count"></p>${note}${sing && micErr ? `<p class="lead">${why}</p>` : heard}<div class="row">${sing && micErr && micErr !== 'no' ? btn('mic', 'Activar el micrófono', 'yellow') : ''}${btn('sung', 'Ya está cantada', sing || me === null ? 'red big' : 'line')}</div>`;
  }
  if (s.phase === 'wok') return `${bigWord(w.w, 1)}<h2>¡La tengo!</h2>${heard}`;
  const g = w.guess || {};
  if (g.wait) return `${bigWord(w.w, 1)}<h2>Buscando la canción…</h2>${heard}`;
  return `${bigWord(w.w, 1)}${heard}<h2>${g.t ? `¿Era «${esc(g.t)}»?` : `¿Vale la de ${name}?`}</h2><p class="lead">${g.t ? esc(g.a) : g.ok ? 'He oído la palabra, pero no reconozco la canción.' : 'No he oído la palabra. Decidid vosotros.'}</p>${note}
  ${alone ? '<p class="lead">Los rivales deciden…</p>' : `<div class="row">${btn({ a: 'wgrade', v: 1 }, `Vale, ${b.pts}`, 'green big')}${btn({ a: 'wgrade', v: 0 }, 'No vale', 'line')}</div>`}
  <form id="ftitle" class="ask" autocomplete="off"><input id="wt" maxlength="80" aria-label="Título de la canción" placeholder="¿Dudas? Su título" autocorrect="off" spellcheck="false"><button class="b line">Comprobar</button></form>`;
}
// me: equipo de quien mira, o null en la pantalla común
let opt = { k: '', at: 0, seen: 0, pick: -1 }, heardK = '';
function optView(s, me) {
  const o = s.opt, on = opt.k === optKey(s) && opt.at, done = me !== null && o.done[me] !== undefined, mine = opt.k === optKey(s) ? opt.pick : -1, left = (role === 'host' && S.local ? [me] : (role === 'host' ? optTeams() : onTeams(s))).filter(t => o.done[t] === undefined);
  const row = o.L.map((x, i) => me === null ? `<div class="optn"><b>${esc(x.t)}</b><small>${esc(x.a)}</small></div>` : btn({ a: 'pick', i }, `<b>${esc(x.t)}</b><small>${esc(x.a)}</small>`, 'optn ' + (mine === i ? 'mine' : ''), on && !done && mine < 0 ? '' : 'disabled')).join('');
  const head = done || mine >= 0 ? `<h2>${mine >= 0 ? `Contestado en ${(opt.ms / 1000).toFixed(1).replace('.', ',')} s` : `${esc(o.done[me])} ya ha contestado`}</h2>` : `<p class="optp"><b id="optp">200</b> puntos</p><div class="optb"><i id="optb"></i></div>`;
  return `${head}${role === 'host' && S.needTap ? btn('tap', 'Toca para que suene', 'yellow') : ''}${role === 'host' && S.local && s.teams.length > 1 ? `<h2 style="color:${s.teams[me].color}">Le toca a ${esc(s.teams[me].name)}</h2>` : ''}<div class="optg ${on || me === null ? '' : 'wait'}">${row}</div>
  ${me === null || done || mine >= 0 ? `<p class="lead">${left.length ? (left.length > 1 ? 'Faltan ' : 'Falta ') + left.map(t => esc(s.teams[t].name)).join(', ') : '&nbsp;'}</p>` : ''}${me === null ? `<div class="row">${btn('giveup', 'Cerrar la ronda', 'mini')}</div>` : ''}`;
}
const onTeams = s => s.teams.map((_, i) => i).filter(i => Object.keys(s.players).some(k => s.players[k].team === i));
const optKey = s => [(P && P.code) || '', role === 'host' ? S.sk0 : s.opt && s.opt.k].join('|');
const optRes = (s, r) => r && r.length ? `<ol class="optr">${r.map(x => `<li style="--c:${s.teams[x.team].color}" class="${x.ok ? '' : 'bad'}"><span>${esc(x.name === s.teams[x.team].name ? x.name : x.name + ', ' + s.teams[x.team].name)}</span><small>${x.ok ? (x.ms / 1000).toFixed(1).replace('.', ',') + ' s' + (x.first ? ', el más rápido' : '') : 'Falla'}</small><b>${x.p > 0 ? '+' : x.p < 0 ? '−' : ''}${Math.abs(x.p)}</b></li>`).join('')}</ol>` : '<p class="lead">Nadie ha contestado</p>';
// El reloj de cada pantalla arranca cuando oye la canción; si no puede sonar, a los 5 segundos.
A.addEventListener('playing', () => { heardK = role === 'host' ? (S ? S.sk : '') : aud.key; });
function tickOpt() {
  const s = role === 'host' ? S : got; if (!s || s.phase !== 'opts') return;
  const k = optKey(s), now = Date.now(), sk = role === 'host' ? S.sk0 : s.opt.k;
  if (opt.k !== k) opt = { k, at: 0, seen: now, pick: -1, ms: 0 };
  if (!opt.at && ((heardK === sk && !A.paused) || (role === 'phone' && !hearing()) || now - opt.seen > 5000)) { opt.at = now; render(); }
  // si el aviso se perdió por el camino, se repite con el mismo tiempo
  if (role === 'phone' && opt.pick >= 0 && s.players[P.id] && s.opt.done[s.players[P.id].team] === undefined && now - opt.sent > 2000) { opt.sent = now; sendP({ a: 'pick', i: opt.pick, ms: opt.ms, q: sk }); }
  const ms = opt.at ? now - opt.at : 0, n = $('#optp'), b = $('#optb');
  if (n) n.textContent = optPts(ms);
  if (b) b.style.transform = `scaleX(${Math.max(0, 1 - ms / (OPT_S * 1000)).toFixed(3)})`;
}
const judgeBtns = s => `<div class="judge">${btn({ a: 'judge', t: 1, r: 1 }, `Título y ${second(s).toLowerCase()}`, 'green')}${btn({ a: 'judge', t: 1 }, 'Solo título', 'line')}${btn({ a: 'judge', r: 1 }, `Solo ${second(s).toLowerCase()}`, 'line')}${btn({ a: 'judge' }, 'Nada', 'line')}</div>`;

function vJoin() {
  return `${garland(7, 7)}<main class="home"><h2>Unirme a la partida</h2><form id="fcode" class="stack"><label class="field">Código de la sala<input id="code" class="codein" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" autofocus></label><button class="b green big">Entrar</button></form>${btn('home', 'Volver', 'mini')}</main>`;
}
const joinForm = s => `<main class="phone"><form id="fjoin" class="center stack"><label class="field">Tu nombre<input id="pname" maxlength="14" value="${esc(P.name)}" autocomplete="off"></label><h3>Elige equipo</h3>${s.teams.map((t, i) => `<button class="b team" name="team" value="${i}" style="--c:${t.color}">${esc(t.name)}</button>`).join('')}</form></main>`;
function vPhone() {
  const s = got, wait = (h, p) => `<main class="phone"><div class="center"><h2>${h}</h2>${p ? `<p class="lead">${p}</p>` : ''}</div></main>`;
  if (!s) {
    const why = !online ? ['Conectando…', 'Si no avanza, prueba a cambiar entre wifi y datos.']
      : quiet ? [`La sala ${esc(P.code)} no responde`, 'Comprueba que el código es el que sale ahora en la tele. Si lleva rato abierta, recarga la tele y crea otra sala.']
        : [`Buscando la sala ${esc(P.code)}…`, 'Un momento.'];
    return `<main class="phone"><div class="center"><h2>${why[0]}</h2><p class="lead">${why[1]}</p>${btn('leave', 'Cambiar código', 'mini')}</div></main>`;
  }
  if (s.gone) return `<main class="phone"><div class="center"><h2>La sala se ha cerrado</h2>${btn('leave', 'Volver', 'mini')}</div></main>`;
  if (quiet) return wait('La tele se ha desconectado', 'En cuanto vuelva, seguimos donde estabais.');
  const me = s.players[P.id];
  if (!me || P.edit) return joinForm(s);
  const t = s.teams[me.team], top = `<header class="bar me" style="--c:${t.color}"><span>${esc(me.name)}, ${esc(t.name)}</span><b>${t.score}</b></header>${role === 'phone' ? btn('hear', hearing() ? 'Sonido en este móvil: sí' : 'Sonido en este móvil: no', 'mini') : ''}${blocked && hearing() ? btn('hearTap', 'Toca para oír la música', 'yellow') : ''}`;
  const wrap = h => `<main class="phone" style="--c:${t.color}">${top}<div class="center">${h}</div>${online ? '' : '<p class="off">Reconectando…</p>'}</main>`;
  const mine = s.buzz && s.buzz.team === me.team;
  if (s.editing) return wrap('<h2>Cambiando los ajustes…</h2><p class="lead">No te vayas: seguís todos dentro.</p>');
  if (s.kind === 'palabra' && SELF.indexOf(s.phase) >= 0) return wrap(wordView(s, me.team));
  if (s.phase === 'opts' && s.opt) return wrap(optView(s, me.team));
  if (s.kind === 'huecos' && SELF.indexOf(s.phase) >= 0) return wrap(gapView(s, me.team));
  if (s.phase === 'lobby') return wrap(`<h2>¡Estás dentro!</h2><p class="lead">Cuando estéis todos, que alguien empiece.</p>${btn('start', 'Empezar', 'red big')}${btn('edit', 'Cambiar nombre o equipo', 'mini')}`);
  if (s.phase === 'loading') return wrap(`<h2>Poniendo el disco…</h2><p class="lead">${s.hear ? 'Preparados' : 'Atentos a la tele'}</p>`);
  if (s.phase === 'play') {
    if (s.out.indexOf(me.team) >= 0) return wrap('<h2>Ya habéis jugado esta</h2><p class="lead">A ver si los demás la sacan.</p>');
    return wrap(`${s.rb ? `<h2>${rebound(s)}</h2>` : ''}${doneLine(s)}${btn('buzz', '¡La sé!', 'bigbuzz')}<div class="row">${s.kind === 'segundo' && s.stopped && s.level < 4 ? btn('more', 'Más segundos', 'yellow') : ''}${btn('pass', 'Pasamos', 'mini')}</div>`);
  }
  if (s.phase === 'buzz') {
    if (s.answer === 'texto') {
      if (s.buzz.id !== P.id) return wrap(`<h2>${esc(s.buzz.name)} ha pulsado</h2><p class="lead">${mine ? '¡Es de tu equipo, chívale!' : 'Si falla o se le acaba el tiempo, hay rebote para ti.'}</p><p class="count" id="count"></p>`);
      const d = k => s.claim[k] !== undefined ? 'hidden' : '';
      return wrap(`<form id="fans" class="stack" autocomplete="off"><p class="count" id="count"></p><label class="field" ${d('title')}>Título<input id="ft" maxlength="80" autocorrect="off" spellcheck="false"></label><label class="field" ${d('artist')}>${second(s)}<input id="fr" maxlength="80" autocorrect="off" spellcheck="false"></label><button class="b red big">Responder</button><p class="lead">Con una de las dos ya puntúas.</p></form>`);
    }
    return wrap('<p class="count" id="count"></p>' + (mine ? '<h2>¡Dilo en voz alta!</h2>' + (s.teams.length > 1 && others(s, me.team) ? '' : btn('show', 'Ver respuesta', 'yellow')) : `<h2>Responde ${esc(s.buzz.name)}</h2><p class="lead">Cuando lo haya dicho, mira la respuesta.</p>${btn('show', 'Ver respuesta', 'yellow big')}${btn('rebote', 'No la sabe: rebote', 'line')}${btn('unbuzz', 'Sin querer, que siga', 'mini')}`));
  }
  if (s.phase === 'judge') return wrap(`<h2>${esc(s.song.t)}</h2><p class="lead">${esc(s.song.a)}</p>` + (mine && others(s, me.team) ? '<p class="lead">Los rivales deciden…</p>' : `<h3>¿Qué ha acertado ${esc(s.buzz.name)}?</h3>${judgeBtns(s)}`));
  if (s.phase === 'reveal') return wrap(`${s.kind === 'palabra' ? wordTop(s) : ''}<h2>${esc(s.song.t || '¡Dada por buena!')}</h2><p class="lead">${esc(s.song.a)}</p>${s.opt ? optRes(s, s.opt.res) : s.kind === 'huecos' || s.kind === 'palabra' ? gained(s) : doneLine(s, 1)}${btn('next', s.round >= s.rounds ? 'Ver el resultado' : 'Siguiente canción', 'red big')}`);
  const best = Math.max.apply(null, s.teams.map(x => x.score));
  return wrap(`<h2>${t.score === best ? (s.teams.filter(x => x.score === best).length > 1 ? '¡Empate!' : '¡Habéis ganado!') : 'Otra vez será'}</h2>${scores(s)}${btn('lobby', 'Otra partida', 'red big')}`);
}
const others = (s, team) => Object.keys(s.players).some(k => s.players[k].team !== team);
let dead = 0;
function tickCount() { const c = $('#count'); if (c) c.textContent = dead ? Math.max(0, Math.ceil((dead - Date.now()) / 1000)) : ''; }
// Quien ha pulsado canta a su móvil; con un solo móvil, escucha la pantalla.
let mic = null, micKey = '', micErr = '', sentAt = 0, pend = null;
const iSing = s => s && s.phase === 'wsing' && (role === 'host' ? s.local || s.buzz.id === 'tv' : s.buzz.id === P.id);
function tickMic() {
  const s = role === 'host' ? S : got, k = iSing(s) ? [s.round, s.buzz.team, (role === 'host' ? s.cut : s.w.cut) || 0].join('|') : '';
  if (k !== micKey) { if (mic) { mic.stop(); mic = null; } micKey = k; micErr = ''; pend = null; if (k) startMic(); }
  if (pend !== null && Date.now() - sentAt > 700) { sentAt = Date.now(); const t = pend; pend = null; if (role === 'host') act({ a: 'heard', t }, null, s.buzz.id); else link.send({ a: 'heard', t, id: P.id }); }
}
function startMic() {
  if (!canHear) { micErr = 'no'; render(); return; }
  const s = role === 'host' ? S : got; if (mic) mic.stop(); micErr = '';
  mic = listen((role === 'host' ? s.wlang : s.w.lang) === 'en' ? 'en-US' : 'es-ES', t => { pend = t.slice(-400); }, e => { mic = null; micErr = e; render(); });
}
let gotAt = 0, aud = {}, blocked = false, lyrAt = '';
const hearing = () => role === 'phone' && !!got && (P.hear === undefined ? got.hear : P.hear);
function clock() {
  if (role === 'host' || (hearing() && !A.paused)) return A.currentTime;
  const n = got && got.snd; if (!n) return 0;
  return n.mode === 'play' ? Math.min(n.top, n.pos + (Date.now() - gotAt) / 1000) : n.pos;
}
function tickLyr() {
  const e = $('#lyr'), l = e && (role === 'host' ? lyrPub() : got.lyr); if (!l) return;
  const x = lyrRows(l, clock()), k = l.a + ':' + x[0];
  if (e.dataset.k !== k) { e.dataset.k = k; e.innerHTML = x[1]; }
}
function tickPhone() {
  tickCount(); tickLyr(); tickMic(); tickOpt();
  if (!A.paused && aud.top && A.currentTime >= aud.top) A.pause();
}
// El móvil suena por su cuenta siguiendo a la tele: mismo fragmento, mismo punto.
function phoneAudio() {
  const n = got && got.snd;
  if (!n || !hearing() || typeof n.url !== 'string' || n.url.indexOf('https://') !== 0) { A.pause(); aud = {}; return; }
  const go = () => { const p = A.play(); if (p) p.then(() => { if (blocked) { blocked = false; render(); } }, e => { if (e.name === 'NotAllowedError' && !blocked) { blocked = true; render(); } }); };
  const now = n.pos + (n.mode === 'play' ? (Date.now() - gotAt) / 1000 : 0);
  if (aud.key !== n.key || aud.url !== n.url) {
    const first = aud.url !== n.url; aud = { key: n.key, url: n.url, top: n.top };
    if (n.mode !== 'play') { A.pause(); aud = {}; return; }
    if (first) A.src = n.url;
    A.currentTime = now; go();
  } else {
    aud.top = n.top;
    if (n.mode === 'pause') A.pause();
    else if (n.mode === 'play') {
      if (Math.abs(A.currentTime - now) > 2 && now < n.top) A.currentTime = now;
      if (A.paused && A.currentTime < n.top - 0.3) go();
    }   // 'stop': dejamos que termine su propio trozo, para que nadie oiga menos que la tele
  }
}

let lastHtml = '';
function render() {
  const h = role === 'home' ? vHome() : role === 'setup' ? vSetup() : role === 'host' ? vHost() : role === 'join' ? vJoin() : vPhone();
  if (h === lastHtml) return;          // no pisamos lo que alguien esté escribiendo
  lastHtml = h; app.innerHTML = h;
  const f = $('#ft'); if (f) { const e = f.parentNode.hidden ? $('#fr') : f; e.focus(); }
}
let tt = 0;
function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, 3500); }

/* ---------- acciones ---------- */
function saveCfg() { store.set('cfg', cfg); }
async function openRoom(code) {
  busy = true; render();
  online = true; quiet = false; aud = {};
  link = await net.host(code, fromPhone, ok => { if (!ok && role === 'host' && link) toast('Conexión perdida, reconectando…'); }, () => S && S.code ? pub() : null);
  busy = false;
  if (!link) { toast('No consigo abrir la sala. ¿Hay internet?'); render(); return false; }
  S.code = link.code; return true;
}
function phoneStart(code) {
  P = { code, id: store.get('pid', '') || Math.random().toString(36).slice(2, 12) + Date.now().toString(36), name: store.get('pname', ''), edit: false };
  store.set('pid', P.id); role = 'phone'; got = null; online = false; quiet = false;
  link = net.join(code, s => {
    const was = got; got = s; gotAt = Date.now();
    if (s.gone) { A.pause(); render(); return; }
    dead = s.left ? gotAt + s.left : 0;
    if (navigator.vibrate && ((s.phase === 'buzz' && (!was || was.phase !== 'buzz') && s.buzz.id === P.id) || (s.rb && was && !was.rb))) navigator.vibrate(120);
    phoneAudio();
    render();
  }, ok => { online = ok; render(); }, q => { quiet = q; render(); });
  render();
}
const needDb = () => loadDb().then(() => render(), () => toast('No se ha podido cargar el catálogo. Recarga la página.'));
const UI = {
  home() { role = 'home'; history.replaceState(null, '', location.pathname + location.search); },
  setup(m) { cfg.local = m.local; cfg.phones = !!m.phones; if (m.phones) cfg.kind = 'opciones'; role = 'setup'; needDb(); },
  settings() { edit(); needDb(); },
  cancelEdit() { if (S.local) { S.editing = false; UI.quit(); } else { S.editing = false; sync(); } },
  selfJoin() { S.selfJoin = true; P = { id: 'tv', code: S.code, name: store.get('pname', '') }; },
  mic() { startMic(); },
  share() { navigator.share({ title: 'Verbena', text: 'Entra en mi sala de Verbena: ' + S.code, url: joinUrl(S.code) }).catch(() => {}); },
  hear() { P.hear = !hearing(); blocked = false; aud = {}; phoneAudio(); },
  hearTap() { aud = {}; phoneAudio(); },
  set(m) { cfg[m.k] = m.v; },
  cat(m) { const i = cfg.cats.indexOf(m.id); if (i < 0) cfg.cats.push(m.id); else cfg.cats.splice(i, 1); },
  allCats(m) { cfg.cats = m.on ? CATS.map(c => c.id) : []; },
  era(m) { cfg.from = m.f; cfg.to = m.t; },
  addTeam() { cfg.teams.push(NAMES[cfg.teams.length]); },
  delTeam() { cfg.teams.pop(); },
  goJoin() { role = 'join'; },
  leave() { A.pause(); if (link) link.close(); link = null; got = null; role = 'join'; history.replaceState(null, '', location.pathname + location.search); },
  edit() { P.edit = true; },
  async create() {
    if (busy) return;
    if (!cfg.artists.trim() && (!DB || !count())) { toast(DB ? 'Con esos ajustes no hay canciones: abre más los años o los estilos' : 'El catálogo aún se está cargando'); return; }
    if (!cfg.local && cfg.teams.length < 2) cfg.teams.push(NAMES[1]);
    if (S && S.editing) { applyCfg(); if (S.local) nextRound(); else sync(); return; }
    S = newGame(); ahead = null;
    if (S.local) { role = 'host'; nextRound(); return; }
    if (await openRoom('')) { role = 'host'; if (cfg.phones) UI.selfJoin(); sync(); render(); }
  },
  async resume() {
    await loadDb().catch(() => {});
    S = store.get('game', null); ahead = null; if (!S || busy) return;
    if (!S.local && !await openRoom(S.code)) return;
    role = 'host'; if (S.players.tv) P = { id: 'tv', code: S.code, name: S.players.tv.name };
    if (S.editing) { S.editing = false; S.phase = 'lobby'; sync(); return; }
    // repetimos la ronda que quedó a medias
    if (S.phase !== 'reveal' && S.phase !== 'loading') S.round = Math.max(0, S.round - 1);
    if (S.round >= S.rounds) { S.phase = 'end'; sync(); } else { S.phase = 'play'; nextRound(); }
  },
  quit() {
    if (S.phase !== 'end' && S.phase !== 'lobby' && !confirm('¿Terminar la partida?')) return;
    A.pause(); if (link) link.close(); link = null; S = null; P = null; ahead = null; store.del('game'); role = 'home';
  },
  tap() { S.needTap = false; play(); },
  adj(m) { S.teams[m.i].score = Math.max(0, S.teams[m.i].score + m.d); sync(); }
};
function run(m) {
  if (m.a === 'pick') {
    if (!opt.at || opt.pick >= 0) return;
    opt.pick = m.i; opt.ms = Date.now() - opt.at; opt.sent = Date.now(); m = Object.assign({}, m, { ms: opt.ms, q: role === 'host' ? S.sk0 : got.opt.k });
    if (role === 'phone' && !online) { opt.pick = -1; toast('Sin conexión, reconectando…'); return; }
    if (role === 'host' && S.local) act(m); else sendP(m);
    render(); return;
  }
  if (UI[m.a]) { UI[m.a](m); saveCfg(); render(); }
  else if (role === 'host' && S.players.tv && ['buzz', 'pass'].indexOf(m.a) >= 0) fromPhone(Object.assign({}, m, { id: 'tv' }));
  else if (role === 'host') act(m);
  else if (role === 'phone' && link) { if (!online) toast('Sin conexión, reconectando…'); link.send(Object.assign({}, m, { id: P.id })); }
}
const sendP = m => { if (role === 'host') fromPhone(Object.assign({}, m, { id: 'tv' })); else link.send(Object.assign({}, m, { id: P.id })); };
// El pulsador responde al tocar, no al soltar.
document.addEventListener('pointerdown', e => {
  unlock();
  const b = e.target.closest('[data-a]'); if (!b) return;
  const m = JSON.parse(b.dataset.a); if (m.a === 'buzz' || (m.a === 'pick' && !b.disabled)) { e.preventDefault(); run(m); }
});
document.addEventListener('click', e => {
  unlock();
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const m = JSON.parse(b.dataset.a); if (m.a !== 'buzz' || e.detail === 0) run(m);
});
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.team !== undefined) cfg.teams[+d.team] = e.target.value;
  if (d.cfg) cfg[d.cfg] = e.target.value;
  if (d.year) { const n = +e.target.value; cfg[d.year] = n >= 1900 && n < 2100 ? n : 0; const c = $('.count2 b'); if (c) c.textContent = count().toLocaleString('es');
    // sin redibujar: se perdería el foco al saltar de una casilla a otra
    document.querySelectorAll('[data-a*="\\"era\\""]').forEach(x => { const m = JSON.parse(x.dataset.a); x.classList.toggle('on', m.f === cfg.from && m.t === cfg.to); }); }
  saveCfg();
});
document.addEventListener('submit', e => {
  e.preventDefault(); const id = e.target.id;
  if (id === 'fcode') {
    const c = $('#code').value.trim().toUpperCase();
    if (c.length !== 5) { toast('El código tiene 5 letras o números'); return; }
    history.replaceState(null, '', location.pathname + location.search + '#' + c); phoneStart(c);
  } else if (id === 'fjoin') {
    const n = $('#pname').value.trim(), sub = e.submitter;
    if (!n) { toast('Escribe tu nombre'); $('#pname').focus(); return; }
    if (!sub || sub.value === '') { toast('Toca tu equipo'); return; }
    P.name = n; P.edit = false; store.set('pname', n); if (role === 'host') S.selfJoin = false;
    sendP({ a: 'join', name: n, team: +sub.value });
    keepAwake(); render();
  } else if (id === 'ftitle') { const t = $('#wt').value.trim(); if (t) { if (role === 'host' && !S.players.tv) act({ a: 'wtitle', t }); else sendP({ a: 'wtitle', t }); } }
  else if (id === 'fans') sendP({ a: 'answer', t: $('#ft').value, r: $('#fr').value });
});
window.addEventListener('hashchange', start);
function start() {
  const h = location.hash.slice(1).toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(h) && role !== 'host') { if (link) link.close(); phoneStart(h); } else render();
}
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
