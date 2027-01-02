"""Paso 2: transcribe cada fragmento bajado en el paso 1. Puede ir a la vez que él; termina cuando existe CARPETA/listo y no queda nada.
Uso: python 2-escuchar.py CARPETA CARPETA_MODELO   -> asr.jsonl (se puede relanzar)   (pip install sherpa-onnx numpy miniaudio)
Modelo: sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8. Las transcripciones no se publican."""
import json, os, re, sys, threading, time, unicodedata
from concurrent.futures import ThreadPoolExecutor
import numpy as np, miniaudio, sherpa_onnx
D, M = sys.argv[1:3]
norm = lambda s: re.sub(r'[^a-z0-9]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)))
def rows(p):
    if os.path.exists(p):
        for l in open(p):
            try: yield json.loads(l)
            except ValueError: pass                      # última línea a medio escribir
done = {x[0] for x in rows(D+'/asr.jsonl')}
rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=M+'/encoder.int8.onnx', decoder=M+'/decoder.int8.onnx', joiner=M+'/joiner.int8.onnx', tokens=M+'/tokens.txt', num_threads=1, model_type='nemo_transducer')
lock, out = threading.Lock(), open(D+'/asr.jsonl', 'a')
def one(k):
    w = []
    try:
        a = miniaudio.decode_file(f'{D}/{k}.mp3', nchannels=1, sample_rate=16000, output_format=miniaudio.SampleFormat.FLOAT32)
        st = rec.create_stream(); st.accept_waveform(16000, np.array(a.samples, dtype=np.float32)); rec.decode_stream(st)
        for tok, t in zip(st.result.tokens, st.result.timestamps):
            if tok.startswith((' ', '▁')) or not w: w.append([tok.strip(' ▁'), t])
            else: w[-1][0] += tok
    except Exception as e: print('mal', k, e, flush=True)
    with lock:
        out.write(json.dumps([k, [[norm(x), round(t, 2)] for x, t in w if norm(x)]])+'\n'); out.flush(); done.add(k)
        if len(done) % 200 == 0: print(len(done), flush=True)
while True:
    end = os.path.exists(D+'/listo')
    todo = [x['id'] for x in rows(D+'/songs.jsonl') if x['lrc'] and x['id'] not in done]
    if not todo:
        if end: break
        time.sleep(20); continue
    with ThreadPoolExecutor(4) as ex: list(ex.map(one, todo[:400]))
print('fin', len(done))
