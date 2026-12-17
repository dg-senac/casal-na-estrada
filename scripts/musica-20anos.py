"""Gera a trilha romântica original e o som de revelação da área /20-anos.

Original: composta aqui (sem samples de terceiros) — uso livre no site.
Saída: public/media/20-anos/musica.ogg e public/media/20-anos/revelar.ogg
"""
import os
import numpy as np
import lameenc

sr = 44100


def gravar_mp3(caminho, audio, taxa=128):
    """Codifica float [-1,1] (N,2) em MP3 com lameenc (sem ffmpeg)."""
    pcm = (np.clip(audio, -1.0, 1.0) * 32767.0).astype('<i2')
    enc = lameenc.Encoder()
    enc.set_bit_rate(taxa)
    enc.set_in_sample_rate(sr)
    enc.set_channels(2)
    enc.set_quality(2)
    dados = enc.encode(pcm.tobytes()) + enc.flush()
    with open(caminho, 'wb') as f:
        f.write(dados)
bpm = 72.0
spb = 60.0 / bpm          # uma colcheia
bar = 4 * spb             # um compasso 4/4
np.random.seed(1712)


def nota(freq, dur, decay=2.0, amps=(1, .55, .28, .14, .07), ganho=1.0):
    n = int(dur * sr)
    t = np.arange(n) / sr
    y = np.zeros(n)
    for k, a in enumerate(amps, start=1):
        y += a * np.sin(2 * np.pi * freq * k * t + np.random.rand() * 6.283) * np.exp(-t * decay * (0.55 + 0.45 * k))
    y *= np.minimum(1.0, t / 0.006)
    return y * ganho


def acorde_pad(freqs, dur, ganho=0.16):
    n = int(dur * sr)
    t = np.arange(n) / sr
    y = np.zeros(n)
    for f in freqs:
        for det in (-0.0035, 0.0, 0.0035):
            y += np.sin(2 * np.pi * f * (1 + det) * t + np.random.rand() * 6.283)
            y += 0.35 * np.sin(2 * np.pi * f * 2 * (1 + det) * t + np.random.rand() * 6.283)
    env = np.minimum(1.0, t / 1.1) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.9))
    return y * env * ganho / len(freqs)


def baixo(freq, dur, ganho=0.5):
    n = int(dur * sr)
    t = np.arange(n) / sr
    y = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2 * t) + 0.08 * np.sin(2 * np.pi * freq * 3 * t)
    env = np.minimum(1.0, t / 0.03) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.35))
    return y * env * ganho


# F | Dm7 | Bbmaj7 | C — quatro compassos, quatro ciclos
N = {'F2': 87.31, 'D2': 73.42, 'Bb1': 58.27, 'C2': 65.41,
     'F3': 174.61, 'A3': 220.0, 'Bb3': 233.08, 'C4': 261.63, 'D4': 293.66,
     'E4': 329.63, 'G3': 196.0, 'F4': 349.23, 'A4': 440.0, 'Bb4': 466.16,
     'C5': 523.25, 'D5': 587.33, 'E5': 659.25, 'F5': 698.46}

ciclo = [
    dict(baixo=N['F2'], pad=[N['F3'], N['A3'], N['C4'], N['E4']],
         arp=[N['F4'], N['C5'], N['A4'], N['E5'], N['F5'], N['E5'], N['A4'], N['C5']]),
    dict(baixo=N['D2'], pad=[N['D4'], N['F3'], N['A3'], N['C4']],
         arp=[N['D4'], N['A4'], N['F4'], N['C5'], N['D5'], N['C5'], N['F4'], N['A4']]),
    dict(baixo=N['Bb1'], pad=[N['Bb3'], N['D4'], N['F3'], N['A3']],
         arp=[N['F4'], N['D5'], N['Bb4'], N['A4'], N['F5'], N['A4'], N['D5'], N['Bb4']]),
    dict(baixo=N['C2'], pad=[N['C4'], N['E4'], N['G3'], N['C4']],
         arp=[N['E4'], N['C5'], N['G3'], N['E5'], N['G3'], N['E5'], N['C5'], N['G3']]),
]

# (compasso local, colcheia inicial, duração em colcheias, frequência)
melodia_ciclo_a = [
    (0, 0, 2, N['C5']), (0, 2, 2, N['D5']), (0, 4, 4, N['C5']),
    (1, 0, 4, N['A4']), (1, 4, 4, N['F4']),
    (2, 0, 2, N['D5']), (2, 2, 2, N['C5']), (2, 4, 4, N['D5']),
    (3, 0, 8, N['C5']),
]
melodia_ciclo_b = [
    (0, 0, 2, N['F5']), (0, 2, 2, N['E5']), (0, 4, 4, N['C5']),
    (1, 0, 4, N['D5']), (1, 4, 4, N['A4']),
    (2, 0, 2, N['F5']), (2, 2, 2, N['D5']), (2, 4, 4, N['C5']),
    (3, 0, 8, N['D5']),
]

total_dur = 16 * bar + 0.5
mix = np.zeros(int(total_dur * sr))
print('renderizando mix...', flush=True)


def add(y, quando):
    i = int(round(quando * sr))
    if i >= len(mix) or i < 0:
        return
    j = min(len(mix), i + len(y))
    mix[i:j] += y[: j - i]


for b in range(16):
    c = ciclo[b % 4]
    t0 = b * bar
    add(baixo(c['baixo'], bar * 0.98), t0)
    add(acorde_pad(c['pad'], bar + 0.4), t0)
    suave = b in (0, 1, 2, 3, 12, 13, 14, 15)
    g = 0.16 if suave else 0.21
    for e, f in enumerate(c['arp']):
        add(nota(f, 1.4, decay=2.4, ganho=g), t0 + e * spb / 2)

for notas, ciclo_n in ((melodia_ciclo_a, 1), (melodia_ciclo_b, 2)):
    for cl, start, dur, f in notas:
        quando = (ciclo_n * 4 + cl) * bar + start * spb / 2
        add(nota(f, dur * spb / 2 + 0.6, decay=1.5, amps=(1, .4, .16, .06), ganho=0.30), quando)

print('reverb...', flush=True)


def reverb(y):
    out = y.copy()
    for delay_ms, g in ((97, 0.26), (141, 0.20), (187, 0.15)):
        d = int(delay_ms * sr / 1000)
        for _ in range(3):
            atraso = g * 0.55 * out[:-d].copy()   # cópia: evita sobreposição de memória
            out[d:] += atraso
    return out


wet = reverb(mix)
desloc = int(0.008 * sr)
mix_dir = mix.copy()
mix_esq = np.concatenate([np.zeros(desloc), mix])[: len(mix)]
stereo = np.empty((len(mix), 2))
stereo[:, 0] = mix + 0.55 * wet
stereo[:, 1] = mix_dir + 0.55 * wet

peak = float(np.max(np.abs(stereo)))
print('pico antes de normalizar:', peak, flush=True)
if not np.isfinite(peak) or peak <= 0:
    raise SystemExit('audio invalido (pico=%r)' % peak)
stereo = stereo / peak * 0.82
n = int(16 * bar * sr)
stereo = stereo[:n]
fade = int(0.06 * sr)
stereo[:fade] *= np.linspace(0, 1, fade)[:, None]
stereo[-fade:] *= np.linspace(1, 0, fade)[:, None]

os.makedirs('public/media/20-anos', exist_ok=True)
print('gravando musica.mp3...', flush=True)
gravar_mp3('public/media/20-anos/musica.mp3', stereo)

print('gravando revelar.mp3...', flush=True)
ch = np.zeros(int(1.6 * sr))
for i, f in enumerate([N['C5'], N['E5'], N['G3'] * 4, N['C5'] * 2]):
    y = nota(f, 1.4, decay=2.6, amps=(1, .5, .25, .1), ganho=0.5 / (i + 1))
    o = int(i * 0.11 * sr)
    fim = min(len(ch), o + len(y))
    ch[o:fim] += y[: fim - o]
wet2 = reverb(ch)
chime = np.stack([ch + 0.5 * wet2, ch + 0.5 * wet2], axis=1)
chime = chime / float(np.max(np.abs(chime))) * 0.8
gravar_mp3('public/media/20-anos/revelar.mp3', chime, taxa=112)

print('musica.mp3: %d KB | %.1fs' % (os.path.getsize('public/media/20-anos/musica.mp3') // 1024, n / sr), flush=True)
print('revelar.mp3: %d KB' % (os.path.getsize('public/media/20-anos/revelar.mp3') // 1024), flush=True)
