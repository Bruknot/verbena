// La tele y los móviles se hablan por un servidor público de mensajes (MQTT). Sin servidor propio.
const local = /^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('broker');
const BROKERS = local ? { A: local } : {
  E: 'wss://broker.emqx.io:8084/mqtt',
  H: 'wss://broker.hivemq.com:8884/mqtt',
  M: 'wss://test.mosquitto.org:8081/mqtt'
};
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = k => Array.from(crypto.getRandomValues(new Uint8Array(k))).map(x => ABC[x % 32]).join('');
const topic = (code, x) => 'verbena-juego/v1/' + code + '/' + x;

function open(letter, will) {
  return window.mqtt.connect(BROKERS[letter], {
    clientId: 'vb' + rnd(12), keepalive: 20, reconnectPeriod: 1500, connectTimeout: 7000, will
  });
}
function tryOpen(letter, will) {
  return new Promise(ok => {
    const c = open(letter, will);
    const t = setTimeout(() => { c.end(true); ok(null); }, 7500);
    c.once('connect', () => { clearTimeout(t); ok(c); });
    c.on('error', () => {});
  });
}
// La primera letra del código dice qué servidor usa la sala.
export async function host(code, onMsg, onLink) {
  for (const l of code ? [code[0]] : Object.keys(BROKERS)) {
    const id = code || l + rnd(4);
    const c = await tryOpen(l, { topic: topic(id, 's'), payload: '{"off":1}', qos: 1, retain: true });
    if (!c) continue;
    let last = null;
    const push = s => { last = s; if (c.connected) c.publish(topic(id, 's'), JSON.stringify(s), { qos: 1, retain: true }); };
    c.subscribe(topic(id, 'p'), { qos: 1 });
    c.on('message', (_, m) => { try { onMsg(JSON.parse(m.toString())); } catch (x) { console.warn(x); } });
    c.on('connect', () => { onLink(true); if (last) push(last); });
    c.on('close', () => onLink(false));
    return { code: id, push, close() { c.publish(topic(id, 's'), '', { qos: 1, retain: true }, () => c.end()); } };
  }
  return null;
}
export function join(code, onState, onLink) {
  if (!BROKERS[code[0]]) return null;
  const c = open(code[0]);
  c.on('connect', () => { c.subscribe(topic(code, 's'), { qos: 1 }, () => onLink(true)); });
  c.on('close', () => onLink(false));
  c.on('error', () => {});
  c.on('message', (_, m) => { try { onState(m.length ? JSON.parse(m.toString()) : { gone: 1 }); } catch (x) { console.warn(x); } });
  return { send: a => { if (c.connected) c.publish(topic(code, 'p'), JSON.stringify(a), { qos: 1 }); }, close: () => c.end(true) };
}
