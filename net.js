// La tele y los móviles se hablan por servidores públicos de mensajes (MQTT). Sin servidor propio.
// Ambos lados se conectan a todos a la vez: basta con que coincidan en uno que funcione.
const local = /^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('broker');
const BROKERS = local ? local.split(',') : [
  'wss://mqtt.eclipseprojects.io:443/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt'
];
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = k => Array.from(crypto.getRandomValues(new Uint8Array(k))).map(x => ABC[x % 32]).join('');
const topic = (code, x) => 'verbena-juego/v2/' + code + '/' + x;

function pool(sub, onMsg, onUp, onLink) {
  let was = false;
  const cs = BROKERS.map(url => {
    const c = window.mqtt.connect(url, { clientId: 'vb' + rnd(12), keepalive: 20, reconnectPeriod: 3000, connectTimeout: 8000 });
    c.on('connect', () => c.subscribe(sub, { qos: 1 }, e => { if (!e) { c.ready = true; link(); onUp(); } }));
    c.on('close', () => { c.ready = false; link(); });
    c.on('error', () => {});
    c.on('message', (_, m) => { let v; try { v = JSON.parse(m.toString()); } catch (e) { return; } if (v) onMsg(v); });
    return c;
  });
  const up = () => cs.some(c => c.ready);
  function link() { const u = up(); if (u !== was) { was = u; onLink(u); } }
  return {
    up,
    send(t, v) { const s = JSON.stringify(v); cs.forEach(c => { if (c.ready) c.publish(t, s, { qos: 1 }); }); },
    close() { cs.forEach(c => c.end()); }
  };
}

export function host(code, onMsg, onLink, getState) {
  return new Promise(done => {
    const id = code || rnd(5), seen = [];
    let n = 0, beat = 0;
    // n crece siempre, también si la tele recarga: así el móvil descarta copias y estados viejos
    const push = s => { n = Math.max(n + 1, Date.now()); p.send(topic(id, 's'), Object.assign({ n }, s)); };
    const again = () => { const s = getState(); if (s) push(s); };
    const room = {
      code: id, push,
      close() { clearInterval(beat); push({ gone: 1 }); setTimeout(p.close, 400); }
    };
    const p = pool(topic(id, 'p'), m => {
      if (m.a === 'hello') { again(); return; }
      if (typeof m.k !== 'string' || seen.indexOf(m.k) >= 0) return;   // el mismo toque llega por varios servidores
      seen.push(m.k); if (seen.length > 200) seen.shift();
      onMsg(m);
    }, () => { clearTimeout(t); done(room); again(); }, onLink);
    const t = setTimeout(() => { clearInterval(beat); p.close(); done(null); }, 15000);
    beat = setInterval(again, 4000);
  });
}

// onWait(true) cuando hace rato que la tele no dice nada.
export function join(code, onState, onLink, onWait) {
  let n = 0, heard = Date.now(), waiting = false;
  const hello = () => p.send(topic(code, 'p'), { a: 'hello' });
  const p = pool(topic(code, 's'), s => {
    if (!(s.n > n)) return;
    n = s.n; heard = Date.now();
    if (waiting) { waiting = false; onWait(false); }
    onState(s);
  }, hello, onLink);
  const t = setInterval(() => {
    const quiet = Date.now() - heard;
    if (quiet > 5000) hello();
    if (quiet > 13000 && !waiting) { waiting = true; onWait(true); }
  }, 2000);
  return { send: a => p.send(topic(code, 'p'), Object.assign({ k: rnd(8) }, a)), close() { clearInterval(t); p.close(); } };
}
