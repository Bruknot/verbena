# Paso 5: índice del modo Palabra. De las letras solo sale qué palabras aparecen en cada canción, sin orden: no se puede reconstruir ninguna letra.
# Uso: python3 tools/5-indice.py CARPETA_BASE asr.jsonl  -> lyr/ids.txt, lyr/*.txt y words.js
import json, re, sys, os, unicodedata, collections, math, random
base, asrf = sys.argv[1:3]; root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
H = 128
def fold(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c))
def toks(s): return re.findall(r'[a-z0-9]+', re.sub(r"['’´`]", '', fold(s)))
def h(w):
    n = 0
    for c in w: n = (n * 31 + ord(c)) % 65521
    return n % H
def b36(n):
    s = ''
    while True:
        s = '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36] + s; n //= 36
        if not n: return s
L = {x['id']: x for x in json.load(open(base + '/base.json'))}
T = {}
for l in open(base + '/letras.jsonl'):
    i, lr, tx = json.loads(l)
    if lr and i in L: T[i] = (lr, tx)
# primero las conocidas: a igualdad, ganan
ids = sorted(T, key=lambda i: (not L[i]['hit'], not L[i].get('mid'), i)); N = len(ids)
post = collections.defaultdict(list)
for n, i in enumerate(ids):
    for w in set(toks(T[i][1])): post[w].append(n)
os.makedirs(root + '/lyr', exist_ok=True)
open(root + '/lyr/ids.txt', 'w').write('\n'.join(f'{i}:{T[i][0]}' for i in ids))
play = {f + e for w in re.findall(r'^(?!\[).+', open(root + '/tools/palabras.txt').read(), re.M) for f in map(fold, w.split()) for e in ('', 's', 'es')}
sh = [[] for _ in range(H)]
for w, p in sorted(post.items()):
    if len(w) > 24 or (len(p) > N * 0.2 and w not in play): continue
    o, prev = [], -1
    for x in p: o.append(b36(x - prev - 1)); prev = x
    sh[h(w)].append(w + ' ' + ','.join(o))
for k, rows in enumerate(sh): open(f'{root}/lyr/{k}.txt', 'w').write('\n'.join(rows))
print(N, 'canciones', len(post), 'palabras', sum(os.path.getsize(f'{root}/lyr/{k}.txt') for k in range(H)) // 1024, 'KB')
# palabras para jugar
asr = {str(k): v for k, v in map(json.loads, open(asrf))}; rows = []; rng = random.Random(7)
for lang, line in re.findall(r'^\[(es|en)\]\n(.*?)(?=^\[|\Z)', open(root + '/tools/palabras.txt').read(), re.M | re.S):
    for w in line.split():
        k = fold(w).replace("'", ''); alt = {k, k + 's', k + 'es'}
        known = [ids[n] for a in alt for n in post.get(a, []) if L[ids[n]]['hit'] and not L[ids[n]].get('f')]
        known = list(dict.fromkeys(known))
        if len(known) < 6: known = list(dict.fromkeys(known + [ids[n] for x in alt for n in post.get(x, []) if L[ids[n]].get('mid') and not L[ids[n]].get('f')][:12 - len(known)]))
        if len(known) < 6: print('pocas:', w, len(known)); continue
        # mejor si la palabra suena en el propio fragmento: así se oye
        at = {i: next((t for x, t in asr.get(str(i), []) if x in alt), None) for i in known}
        a = [i for i in known if at[i] is not None]; b = [i for i in known if at[i] is None]; rng.shuffle(a); rng.shuffle(b)
        rows.append(f'{w}|{lang}|' + ','.join(f'{i}:{max(0, at[i] - 4):.0f}' if at[i] is not None else str(i) for i in (a + b[:max(0, 5 - len(a))])[:12]))
open(root + '/words.js', 'w').write('// Generado por tools/5-indice.py. palabra|idioma|canciones de ejemplo (id Deezer:segundo)\nexport const WORDS = `' + '\n'.join(rows) + '`;\n')
print(len(rows), 'palabras para jugar')
