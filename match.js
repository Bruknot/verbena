// Comparación tolerante: perdona tildes, erratas, "feat.", paréntesis y artículos.
export function norm(s) {
  return String(s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s-\s.*$/, ' ')
    .replace(/\b(feat|ft|featuring)\b.*$/, ' ')
    .replace(/&/g, ' y ').replace(/\band\b/g, 'y').replace(/['’´`.]/g, '')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .replace(/^\s*(the|el|la|los|las|un|una)\s+(?=\S)/, '')
    .trim();
}
function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++)
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
export function sim(a, b) {
  const m = Math.max(a.length, b.length);
  return m ? 1 - lev(a, b) / m : 0;
}
const hasWords = (big, small) => (' ' + big + ' ').indexOf(' ' + small + ' ') >= 0;

export function titleOk(guess, title) {
  const g = norm(guess), t = norm(title);
  if (!g || !t) return false;
  if (sim(g.replace(/ /g, ''), t.replace(/ /g, '')) >= 0.75) return true;
  // media frase del título vale; el título dentro de una respuesta algo más larga, también
  if (hasWords(t, g) && g.length >= 4 && g.length >= t.length * 0.5) return true;
  return hasWords(g, t) && t.length >= 4 && t.length >= g.length * 0.5;
}
export function artistOk(guess, artist) {
  const g = norm(guess);
  if (!g) return false;
  const all = [artist].concat(String(artist).split(/\s*(?:,|&|\/|\bfeat\.?|\bft\.?|\sy\s|\scon\s)\s*/i));
  return all.some(x => {
    const a = norm(x);
    if (!a) return false;
    if (sim(g.replace(/ /g, ''), a.replace(/ /g, '')) >= 0.75) return true;
    if (g.length >= 4 && hasWords(a, g)) return true;          // "Iglesias", "Sabina"
    if (a.length >= 4 && hasWords(g, a)) return true;
    return a.split(' ').some(w => w.length >= 5 && sim(g, w) >= 0.8);
  });
}
