"""Paso 2: transcribe cada fragmento y averigua en qué segundo de la canción empieza.
Uso: python 2-alinear.py CARPETA CARPETA_MODELO salida.js   (pip install sherpa-onnx numpy miniaudio)
Modelo: sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8. No guarda letras, solo identificadores y tiempos."""
import json, os, re, statistics, sys, threading, unicodedata
from concurrent.futures import ThreadPoolExecutor
import numpy as np, miniaudio, sherpa_onnx
D, M, OUT = sys.argv[1:4]
norm = lambda s: re.sub(r'[^a-z0-9 ]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)))

def asr_all(songs):
    cache = D + '/asr.json'
    done = json.load(open(cache)) if os.path.exists(cache) else {}
    rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=M+'/encoder.int8.onnx', decoder=M+'/decoder.int8.onnx', joiner=M+'/joiner.int8.onnx', tokens=M+'/tokens.txt', num_threads=1, model_type='nemo_transducer')
    lock, n = threading.Lock(), [0]
    def one(s):
        k = str(s['id'])
        if k in done: return
        try: a = miniaudio.decode_file(f'{D}/{k}.mp3', nchannels=1, sample_rate=16000, output_format=miniaudio.SampleFormat.FLOAT32)
        except Exception: return
        st = rec.create_stream(); st.accept_waveform(16000, np.array(a.samples, dtype=np.float32)); rec.decode_stream(st)
        w = []
        for tok, t in zip(st.result.tokens, st.result.timestamps):
            if tok.startswith((' ', '▁')) or not w: w.append([tok.strip(' ▁'), t])
            else: w[-1][0] += tok
        done[k] = [[norm(x).replace(' ', ''), round(t, 2)] for x, t in w if norm(x)]
        with lock:
            n[0] += 1
            if n[0] % 100 == 0:
                with open(cache+'.tmp', 'w') as f: json.dump(dict(done), f)
                os.replace(cache+'.tmp', cache); print(len(done), flush=True)
    songs = [s for s in songs if s['lrc']]
    with ThreadPoolExecutor(4) as ex: list(ex.map(one, songs))
    json.dump(done, open(cache, 'w')); return done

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

songs = json.load(open(D+'/songs.json')); A = asr_all(songs); res, why = {}, {}
for s in songs:
    asr = A.get(str(s['id']), []); best = None
    if not s['lrc']: why[s['t']] = 'sin letra sincronizada'; continue
    if len(asr) < 12: why[s['t']] = f'apenas se entiende la voz ({len(asr)} palabras)'; continue
    for l in s['lrc']:
        L = parse(l['text']); r = align(asr, L) if L else None
        if r and (best is None or r[1]-r[3]*.3 > best[1][1]-best[1][3]*.3): best = (l, r, L)
    if not best or best[1][1] < .45 or best[1][3] > .45 or best[1][4] < 2: why[s['t']] = 'no encaja: ' + (str([round(x, 2) for x in (best[1][1], best[1][3])]) if best else '-'); continue
    l, (off, q, hits, dev, _), L = best; gaps = []
    for i, (t, tx) in enumerate(L):
        ws = norm(tx).split()
        if not ws or i+1 >= len(L): continue
        a, b = t-off, L[i+1][0]-off
        heard = sum((i, j) in hits for j in range(len(ws)))/len(ws)
        before = [x for x in L[:i] if x[1] and 0 <= x[0]-off < a]
        if any(norm(x[1]) == norm(tx) for x in before): continue      # ya habría salido en pantalla
        if 7 <= a <= 23 and 1.6 <= b-a <= 7 and b <= 27.5 and 3 <= len(ws) <= 10 and heard >= .5 and len(before) >= 2: gaps.append(i)
    if gaps: res[s['id']] = [l['id'], round(off, 2), gaps]
    else: why[s['t']] = 'sin una frase buena para cortar'
with open(OUT, 'w') as f:
    f.write('// Generado por tools/. id Deezer: [id LRCLIB, segundo donde empieza el fragmento, líneas que se pueden tapar]\nexport const GAPS = {\n')
    f.write(',\n'.join(str(k)+':'+json.dumps(v, separators=(',', ':')) for k, v in res.items())+'\n};\n')
print(len(res), 'canciones con huecos de', len(songs))
from collections import Counter
print(Counter(re.sub(r'[:(].*', '', v) for v in why.values()))
