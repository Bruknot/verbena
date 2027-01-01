import { GROUPS, CATS, ERAS } from './cats.js?v=4';
import { titleOk, artistOk } from './match.js';
import { resolve, resolveGap, byArtist } from './music.js?v=4';
import * as net from './net.js?v=3';

const $ = q => document.querySelector(q), app = $('#app');
const COLORS = ['#ff5a3c', '#ffc233', '#4cc9a4', '#5aa9ff', '#ff8fc0', '#b79cff'];
const NAMES = ['Tomates', 'Limones', 'Mentas', 'Arándanos', 'Chicles', 'Uvas'];
const LEVELS = [1, 2, 5, 10, 29], LPTS = [200, 150, 100, 70, 50];
const ANSWER_S = 25;
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('vb_' + k)); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('vb_' + k, JSON.stringify(v)); } catch (e) { /* modo privado */ } },
  del(k) { try { localStorage.removeItem('vb_' + k); } catch (e) { /* modo privado */ } }
};
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

// El catálogo pesa: solo lo descarga quien crea la partida, no los móviles.
let DB = null, GAPS = {};
const loadDb = () => DB ? Promise.resolve() : Promise.all([import('./db.js?v=6'), import('./gaps.js?v=4')]).then(m => {
  GAPS = m[1].GAPS;
  DB = m[0].DB.split('\n').map(l => { const x = l.split('|'); return { id: +x[0], t: x[1], a: x[2], y: +x[3], c: x[4].split(','), lv: x[5][0], film: x[5][1] === 'f' }; });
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
let cfg = Object.assign({ kind: 'mezcla', rounds: 10, answer: 'texto', sound: 'tele', level: 'hits', from: 0, to: 0, cats: CATS.filter(c => c.def).map(c => c.id), artists: '', teams: NAMES.slice(0, 2), local: false }, store.get('cfg', {}));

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
    teams: makeTeams(), players: {}, hear: cfg.sound === 'todos', sk: 0, turnN: 0
  };
}
const makeTeams = () => cfg.teams.map((n, i) => ({ name: n.trim() || NAMES[i], color: COLORS[i], score: 0 }));
// Ajustes nuevos en la misma sala: nadie tiene que volver a entrar.
function applyCfg() {
  S.rounds = cfg.rounds; S.kindCfg = cfg.kind; S.answer = S.local ? 'voz' : cfg.answer; S.hear = cfg.sound === 'todos';
  S.teams = makeTeams(); S.queue = []; ahead = null; S.round = 0; S.song = null; S.error = '';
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
    left: S.phase === 'buzz' && S.limit ? Math.max(0, S.limit - 1500 - Date.now()) : 0, turn: S.turn, val: S.val, nobody: !!S.nobody, gain: S.gain, snd: snd(), lyr: lyrPub()
  };
}
// Lo que necesita un móvil para sonar igual que la tele. sk cambia cada vez que se arranca desde otro punto.
function top() {
  if (S.kind === 'huecos' && S.song && S.phase !== 'reveal') return S.phase === 'check' ? Math.min(29.5, S.song.gap.b + 0.5) : S.song.gap.a;
  return S.kind === 'segundo' && S.phase !== 'reveal' ? LEVELS[S.level] : 29.5;
}
function snd() {
  if (!S.song || ['play', 'buzz', 'judge', 'sing', 'check', 'reveal'].indexOf(S.phase) < 0) return null;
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
  return S.kind === 'segundo' ? LPTS[S.level] : Math.max(50, Math.round((100 - A.currentTime * 50 / 29) / 5) * 5);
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
const ORDER = ['clasico', 'huecos', 'segundo'];
const kindOf = n => S.kindCfg === 'mezcla' ? ORDER[(n - 1) % 3] : S.kindCfg;
async function findNext(round) {
  let net2 = 0;
  while (S && S.queue.length) {
    let kind = kindOf(round), i = 0;
    if (kind === 'huecos') { i = S.queue.findIndex(gapOf); if (i < 0) { i = 0; kind = 'clasico'; } }
    const s = S.queue.splice(i, 1)[0];
    try { const r = kind === 'huecos' ? await resolveGap(s.id, gapOf(s)) : await resolve(s); net2 = 0; if (r) return Object.assign({ kind }, s, r); }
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
  const on = active(); S.turn = on.length ? on[S.turnN++ % on.length] : 0;
  const seen = store.get('seen', []); seen.push(skey(song)); store.set('seen', seen.slice(-4000));
  A.src = song.url; from(0); keepAwake(); sync();
  const p = findNext(S.round + 1); p.catch(() => {}); ahead = { p, at: Date.now() };
}
A.addEventListener('error', () => {
  if (role !== 'host' || !S || S.phase !== 'play' || !S.song || A.src.indexOf('data:') === 0) return;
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
  from(S.kind === 'huecos' ? S.song.gap.a : 0); sync();
}
function award(title, artist) {
  const i = S.buzz.team, pts = S.buzz.pts;
  if (title && S.claim.title === undefined) { S.claim.title = i; S.teams[i].score += pts; }
  if (artist && S.claim.artist === undefined) { S.claim.artist = i; S.teams[i].score += pts; }
  beep(title || artist ? [660, 880, 1320] : [220, 160]);
}
const PHONE_OK = ['join', 'start', 'buzz', 'answer', 'more', 'pass', 'next', 'show', 'judge', 'unbuzz', 'lobby', 'rebote', 'check', 'grade'];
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
    case 'buzz':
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
      if (S.phase !== 'play' || S.out.indexOf(team) >= 0) return;
      S.out.push(team); if (!open().length) reveal(); else sync(); return;
    case 'giveup': if (S.phase === 'play') reveal(); return;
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
  else if (S.phase === 'check' && !S.stopped && (A.currentTime >= top() || A.ended)) { A.pause(); S.stopped = true; sync(); }
  if (S.limit) dead = S.limit - 1500;
  tickCount(); tickLyr();
  const pts = $('#pts'), vin = $('#vinyl'), left = $('#left');
  if (pts && S.phase === 'play') pts.textContent = points();
  if (vin) { vin.classList.toggle('spin', !A.paused); vin.style.setProperty('--p', Math.min(1, A.currentTime / 29.5)); }
  if (left) left.textContent = S.limit ? Math.max(0, Math.ceil((S.limit - (S.phase === 'buzz' ? 1500 : 0) - now) / 1000)) : '';
}, 60);

/* ---------- vistas ---------- */
const btn = (a, txt, cls, extra) => `<button class="b ${cls || ''}" data-a='${esc(JSON.stringify(typeof a === 'string' ? { a } : a))}' ${extra || ''}>${txt}</button>`;
const KINDS = { clasico: ['Clásico', 'Suena la canción. Cuanto antes pulses, más puntos.'], huecos: ['Huecos', 'Sale la letra, se corta la música y os toca cantar lo que falta.'], segundo: ['Un segundo', 'Suena 1 segundo, luego 2, 5, 10… Acierta con lo mínimo.'], mezcla: ['Mezcla', 'Los tres modos, uno detrás de otro.'] };
const vinyl = (color, inner) => `<div id="vinyl" class="vinyl" style="--c:${color || 'var(--cream)'}"><div class="disc"></div><div class="label">${inner || ''}</div></div>`;
const scores = (s, edit) => `<ol class="scores">${s.teams.map((t, i) => `<li style="--c:${t.color}" class="${s.out && s.out.indexOf(i) >= 0 && ['play', 'buzz', 'judge'].indexOf(s.phase) >= 0 ? 'isout' : ''} ${s.buzz && s.buzz.team === i ? 'isbuzz' : ''}"><span>${esc(t.name)}</span><b>${t.score}</b>${edit ? `<i>${btn({ a: 'adj', i, d: -50 }, '−50', 'mini', `aria-label="Quitar 50 a ${esc(t.name)}"`)}${btn({ a: 'adj', i, d: 50 }, '+50', 'mini', `aria-label="Sumar 50 a ${esc(t.name)}"`)}</i>` : ''}</li>`).join('')}</ol>`;
const second = s => (s.film || (s.song && s.song.film)) ? 'Película' : 'Artista';

function vHome() {
  const g = store.get('game', null);   // sin S: aquí no hay partida en marcha
  return `<main class="home"><h1>Verbena</h1><p class="lead">Suena una canción. Gana quien la reconozca antes.</p>
  <div class="stack">
  ${g && g.phase !== 'lobby' && g.phase !== 'end' ? btn('resume', `Continuar la partida<small>Ronda ${g.round} de ${g.rounds}</small>`, 'yellow') : ''}
  ${btn({ a: 'setup', local: false }, 'Crear partida en la tele<small>La música suena aquí y cada móvil es un pulsador</small>', 'red')}
  ${btn('goJoin', 'Unirme con mi móvil<small>Con el código que sale en la tele</small>', 'green')}
  ${btn({ a: 'setup', local: true }, 'Jugar con un solo móvil<small>En el centro de la mesa, un botón por equipo</small>', 'line')}
  </div></main>`;
}
function vSetup() {
  const opt = (k, v, t, d) => btn({ a: 'set', k, v }, t + (d ? `<small>${d}</small>` : ''), 'opt ' + (cfg[k] === v ? 'on' : ''), `aria-pressed="${cfg[k] === v}"`);
  return `<main class="setup"><header>${S && S.editing ? btn('cancelEdit', 'Volver', 'mini') : btn('home', 'Volver', 'mini')}<h2>${S && S.editing && !S.local ? `Ajustes de la sala ${esc(S.code)}` : cfg.local ? 'Un solo móvil' : 'Partida en la tele'}</h2></header>
  <section><h3>Equipos</h3><div class="teams">${cfg.teams.map((n, i) => `<label style="--c:${COLORS[i]}"><input data-team="${i}" maxlength="14" value="${esc(n)}" aria-label="Nombre del equipo ${i + 1}"></label>`).join('')}</div>
  <div class="row">${cfg.teams.length < 6 ? btn('addTeam', 'Añadir equipo', 'mini') : ''}${cfg.teams.length > (cfg.local ? 1 : 2) ? btn('delTeam', 'Quitar el último', 'mini') : ''}</div></section>
  <section><h3>Modo</h3><div class="opts">${Object.keys(KINDS).map(k => opt('kind', k, KINDS[k][0], KINDS[k][1])).join('')}</div></section>
  ${cfg.local ? '' : `<section><h3>Cómo se responde</h3><div class="opts">${opt('answer', 'texto', 'Escribiendo', 'El móvil corrige solo y perdona erratas')}${opt('answer', 'voz', 'En voz alta', 'Los rivales dicen si está bien')}</div></section>
  <section><h3>Dónde suena</h3><div class="opts">${opt('sound', 'tele', 'Solo en la tele', 'Para jugar todos en el mismo salón')}${opt('sound', 'todos', 'También en los móviles', 'Para jugar a distancia, con una llamada abierta para oíros')}</div></section>`}
  <section><h3>Música</h3><p class="lead count2">${DB ? `<b>${count().toLocaleString('es')}</b> canciones con estos ajustes` : 'Cargando el catálogo…'}</p>
  <div class="opts">${opt('level', 'hits', 'Las más conocidas', 'Para jugar todos')}${opt('level', 'medias', 'Nivel intermedio', 'Añade éxitos menos evidentes')}${opt('level', 'todas', 'Todo el catálogo', 'Para muy melómanos')}</div>
  <h4>Años</h4><div class="chips">${ERAS.map(e => btn({ a: 'era', f: e[1], t: e[2] }, e[0], 'chip ' + (cfg.from === e[1] && cfg.to === e[2] ? 'on' : ''), `aria-pressed="${cfg.from === e[1] && cfg.to === e[2]}"`)).join('')}</div>
  <div class="years"><label class="field">Desde<input type="number" inputmode="numeric" data-year="from" min="1920" max="2030" value="${cfg.from || ''}" placeholder="1985"></label><label class="field">Hasta<input type="number" inputmode="numeric" data-year="to" min="1920" max="2030" value="${cfg.to || ''}" placeholder="1992"></label></div>
  ${GROUPS.map(g => `<h4>${g[1]}</h4><div class="chips">${CATS.filter(c => c.g === g[0]).map(c => btn({ a: 'cat', id: c.id }, c.name, 'chip ' + (cfg.cats.indexOf(c.id) >= 0 ? 'on' : ''), `aria-pressed="${cfg.cats.indexOf(c.id) >= 0}"`)).join('')}</div>`).join('')}
  <div class="row left">${btn({ a: 'allCats', on: 1 }, 'Marcar todas', 'mini')}${btn({ a: 'allCats', on: 0 }, 'Quitar todas', 'mini')}</div>
  <label class="field">Vuestros artistas (opcional, separados por comas)<input data-cfg="artists" value="${esc(cfg.artists)}" placeholder="Camela, Estopa, Vetusta Morla" maxlength="300"></label></section>
  <section><h3>Rondas</h3><div class="opts three">${[5, 10, 20].map(n => opt('rounds', n, String(n))).join('')}</div></section>
  ${btn('create', busy ? 'Abriendo la sala…' : S && S.editing && !S.local ? 'Guardar y volver a la sala' : cfg.local ? 'Empezar' : 'Abrir sala', 'red big', busy ? 'disabled' : '')}</main>`;
}
function qr(url) { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
const joinUrl = code => location.origin + location.pathname + (location.search || '') + '#' + code;
const SELF = ['play', 'buzz', 'judge', 'sing', 'check'];
function vHost() {
  if (S.editing) return vSetup();
  if (S.selfJoin) { got = pub(); return joinForm(got); }
  if (S.players.tv && SELF.indexOf(S.phase) >= 0) { got = pub(); return vPhone(); }
  if (S.phase === 'lobby') {
    const n = Object.keys(S.players).length;
    return `<main class="lobby"><div class="qr">${qr(joinUrl(S.code))}</div><div class="side"><p class="lead">Apunta con la cámara del móvil, o entra en<br><b>${esc((location.host + location.pathname).replace(/\/$/, ''))}</b><br>y escribe este código</p><p class="code">${esc(S.code)}</p></div>
    <div class="rosters">${S.teams.map((t, i) => `<div style="--c:${t.color}"><h3>${esc(t.name)}</h3><p>${Object.keys(S.players).filter(k => S.players[k].team === i).map(k => esc(S.players[k].name)).join(', ') || 'Sin nadie todavía'}</p></div>`).join('')}</div>
    <div class="row">${btn('start', n ? 'Empezar' : 'Esperando móviles…', 'red big', n ? '' : 'disabled')}${btn('settings', 'Ajustes', 'line')}${btn('selfJoin', S.players.tv ? 'Cambiar mi equipo' : 'Jugar también desde aquí', 'line')}${btn('quit', 'Cerrar sala', 'mini')}</div></main>`;
  }
  const bar = `<header class="bar"><span>Ronda ${S.round} de ${S.rounds}</span><span>${KINDS[S.kind][0]}</span>${S.local ? '' : `<span class="tag">${esc(S.code)}</span>`}${btn('quit', 'Salir', 'mini')}</header>`;
  let mid = ''; const v = S.kind === 'huecos' ? pub() : null;
  if (S.phase === 'loading') mid = S.error ? `<h2>${esc(S.error)}</h2><div class="row">${btn('start', 'Reintentar', 'red')}</div>` : `${vinyl()}<h2>Poniendo el disco…</h2>`;
  else if (v && SELF.indexOf(S.phase) >= 0) mid = gapView(v, null);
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
  else if (S.phase === 'reveal') mid = `${songCard(S.song)}${v ? gained(v) : doneLine(S, 1)}${S.last ? `<p class="lead">${esc(S.teams[S.last.team].name)} ha escrito: «${esc([S.last.t, S.last.r].filter(Boolean).join(', ') || 'nada')}»</p>` : ''}<div class="row">${btn('next', S.round >= S.rounds ? 'Ver el resultado' : 'Siguiente canción', 'red big')}</div>`;
  else if (S.phase === 'end') {
    const o = S.teams.slice().sort((a, b) => b.score - a.score), tie = o[1] && o[0].score === o[1].score;
    mid = `${vinyl(tie ? '' : o[0].color)}<h1 style="color:${tie ? 'var(--cream)' : o[0].color}">${tie ? '¡Empate!' : 'Ganan ' + esc(o[0].name)}</h1><div class="row">${btn('settings', 'Otra partida', 'red big')}${btn('quit', 'Terminar', 'mini')}</div>`;
  }
  return `<main class="stage ${S.local ? 'islocal' : ''} ph-${S.phase}">${bar}<div class="mid">${mid}</div>${scores(S, S.phase === 'reveal')}</main>`;
}
const songCard = s => `<div class="song">${s.img && /^https:/.test(s.img) ? `<img src="${esc(s.img)}" alt="" onerror="this.remove()">` : ''}<div><h2>${esc(s.t)}</h2><p>${esc(s.a)}${s.y ? `<small>${s.y}</small>` : ''}</p></div></div>`;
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
const judgeBtns = s => `<div class="judge">${btn({ a: 'judge', t: 1, r: 1 }, `Título y ${second(s).toLowerCase()}`, 'green')}${btn({ a: 'judge', t: 1 }, 'Solo título', 'line')}${btn({ a: 'judge', r: 1 }, `Solo ${second(s).toLowerCase()}`, 'line')}${btn({ a: 'judge' }, 'Nada', 'line')}</div>`;

function vJoin() {
  return `<main class="home"><h2>Unirme a la partida</h2><form id="fcode" class="stack"><label class="field">Código de la tele<input id="code" class="codein" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" autofocus></label><button class="b green big">Entrar</button></form>${btn('home', 'Volver', 'mini')}</main>`;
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
  if (s.kind === 'huecos' && SELF.indexOf(s.phase) >= 0) return wrap(gapView(s, me.team));
  if (s.phase === 'lobby') return wrap(`<h2>¡Estás dentro!</h2><p class="lead">Cuando estéis todos, que alguien empiece.</p>${btn('start', 'Empezar', 'red big')}${btn('edit', 'Cambiar nombre o equipo', 'mini')}`);
  if (s.phase === 'loading') return wrap('<h2>Poniendo el disco…</h2><p class="lead">Atentos a la tele</p>');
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
  if (s.phase === 'reveal') return wrap(`<h2>${esc(s.song.t)}</h2><p class="lead">${esc(s.song.a)}</p>${s.kind === 'huecos' ? gained(s) : doneLine(s, 1)}${btn('next', s.round >= s.rounds ? 'Ver el resultado' : 'Siguiente canción', 'red big')}`);
  const best = Math.max.apply(null, s.teams.map(x => x.score));
  return wrap(`<h2>${t.score === best ? (s.teams.filter(x => x.score === best).length > 1 ? '¡Empate!' : '¡Habéis ganado!') : 'Otra vez será'}</h2>${scores(s)}${btn('lobby', 'Otra partida', 'red big')}`);
}
const others = (s, team) => Object.keys(s.players).some(k => s.players[k].team !== team);
let dead = 0;
function tickCount() { const c = $('#count'); if (c) c.textContent = dead ? Math.max(0, Math.ceil((dead - Date.now()) / 1000)) : ''; }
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
  tickCount(); tickLyr();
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
  setup(m) { cfg.local = m.local; role = 'setup'; needDb(); },
  settings() { edit(); needDb(); },
  cancelEdit() { if (S.local) { S.editing = false; UI.quit(); } else { S.editing = false; sync(); } },
  selfJoin() { S.selfJoin = true; P = { id: 'tv', code: S.code, name: store.get('pname', '') }; },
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
    if (await openRoom('')) { role = 'host'; sync(); }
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
    A.pause(); if (link) link.close(); link = null; S = null; ahead = null; store.del('game'); role = 'home';
  },
  tap() { S.needTap = false; play(); },
  adj(m) { S.teams[m.i].score = Math.max(0, S.teams[m.i].score + m.d); sync(); }
};
function run(m) {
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
  const m = JSON.parse(b.dataset.a); if (m.a === 'buzz') { e.preventDefault(); run(m); }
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
  } else if (id === 'fans') sendP({ a: 'answer', t: $('#ft').value, r: $('#fr').value });
});
window.addEventListener('hashchange', start);
function start() {
  const h = location.hash.slice(1).toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(h) && role !== 'host') { if (link) link.close(); phoneStart(h); } else render();
}
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
