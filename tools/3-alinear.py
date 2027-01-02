"""Paso 3: compara lo escuchado con la letra y averigua en qué segundo de la canción empieza cada fragmento.
Uso: python 3-alinear.py CARPETA salida.js   No guarda letras, solo identificadores y tiempos."""
import json, re, statistics, sys, unicodedata
import numpy as np
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
D, OUT = sys.argv[1:3]
norm = lambda s: re.sub(r'[^a-z0-9 ]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)))

def parse(text):
    L = []
    for row in text.splitlines():
        ts = re.findall(r'\[(\d+):(\d+(?:\.\d+)?)\]', row); tx = re.sub(r'\[[^\]]*\]', '', row).strip()
        for m, s in ts: L.append((int(m)*60+float(s), tx))
    return sorted(L)

def align(asr, L):
    W = []                                     # palabra, tiempo estimado, línea, posición
    for i, (t, tx) in enumerate(L):
        ws = norm(tx).split(); end = L[i+1][0] if i+1 < len(L) else t+4
        span = min(end-t, 0.45*len(ws)+0.6)
        for j, w in enumerate(ws): W.append((w, t+span*j/max(1, len(ws)), i, j))
    votes = [lt-at for a, at in asr for w, lt, _, _ in W if a == w and len(a) > 2]
    if not votes: return None
    v = np.array(votes); best = max(v, key=lambda o: np.sum(np.abs(v-o) < 0.8))
    for _ in range(2):
        hit = [(at, lt, i, j) for a, at in asr for w, lt, i, j in W if a == w and abs(lt-at-best) < 1.3]
        first = [lt-at for at, lt, i, j in hit if j == 0]
        use = first if len(first) >= 2 else [lt-at for at, lt, _, _ in hit]
        if not use: return None
        best = statistics.median(use)
    used, ok = set(), 0
    for a, at in asr:
        for k, (w, lt, i, j) in enumerate(W):
            if k not in used and a == w and abs(lt-at-best) < 1.3: used.add(k); ok += 1; break
    dev = statistics.median([abs(x-best) for x in first]) if first else 9
    return best, ok/max(1, len(asr)), {W[k][2:4] for k in used}, dev, len(first)

def rows(p):
    for l in open(p):
        try: yield json.loads(l)
        except ValueError: pass
A = {}
def one(s):
    """-> (id, [lrclib, desfase, líneas]) o (id, motivo)"""
    asr = A[s['id']]; best = None
    if len(asr) < 12: return s['id'], 'apenas se entiende la voz'
    for l in s['lrc']:
        L = parse(l['text']); r = align(asr, L) if L else None
        if r and (best is None or r[1]-r[3]*.3 > best[1][1]-best[1][3]*.3): best = (l, r, L)
    if not best or best[1][1] < .45 or best[1][3] > .45 or best[1][4] < 2: return s['id'], 'no encaja'
    l, (off, q, hits, dev, _), L = best; gaps, easy = [], []      # easy: se puede jugar, pero con menos contexto o frase más larga
    for i, (t, tx) in enumerate(L):
        ws = norm(tx).split()
        if not ws or i+1 >= len(L): continue
        a, b = t-off, L[i+1][0]-off
        heard = sum((i, j) in hits for j in range(len(ws)))/len(ws)
        before = [x for x in L[:i] if x[1] and 0 <= x[0]-off < a]
        if any(norm(x[1]) == norm(tx) for x in before): continue      # ya habría salido en pantalla
        if 7 <= a <= 23 and 1.6 <= b-a <= 7 and b <= 27.5 and 3 <= len(ws) <= 10 and heard >= .5 and len(before) >= 2: gaps.append(i)
        if 6 <= a <= 23.5 and 1.5 <= b-a <= 8.5 and b <= 28 and 3 <= len(ws) <= 12 and heard >= .5 and before: easy.append(i)
    gaps = gaps or easy
    return s['id'], [l['id'], round(off, 2), gaps] if gaps else 'sin una frase buena para cortar'

if __name__ == '__main__':
    A.update((k, v) for k, v in rows(D+'/asr.jsonl'))
    songs = list({s['id']: s for s in rows(D+'/songs.jsonl') if s['lrc'] and s['id'] in A}.values())
    with ProcessPoolExecutor(4) as ex: R = dict(ex.map(one, songs, chunksize=50))
    res = {k: v for k, v in R.items() if isinstance(v, list)}
    with open(OUT, 'w') as f:
        f.write('// Generado por tools/. id Deezer: [id LRCLIB, segundo donde empieza el fragmento, líneas que se pueden tapar]\nexport const GAPS = {\n')
        f.write(',\n'.join(str(k)+':'+json.dumps(v, separators=(',', ':')) for k, v in res.items())+'\n};\n')
    print(len(res), 'canciones con huecos de', len(songs), Counter(v for v in R.values() if isinstance(v, str)))
