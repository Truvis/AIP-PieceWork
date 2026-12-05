# tools/spectrograms.py — pictures of the music renders made by tools/music-render.mjs. For each style:
# a spectrogram on the left (which frequencies sound when, up to 8 kHz) and its loudness over time on
# the right (dBFS, in 1/20-second steps). Useful for spotting clipping, gaps, a harsh high end, or a
# style that drifts louder or quieter.
#
# Needs Python 3 with numpy and matplotlib (pip install numpy matplotlib).
# Usage: run  node tools/music-render.mjs  first, then
#   python3 tools/spectrograms.py                      every style
#   python3 tools/spectrograms.py lofi,harp out.png    only these styles, saved to out.png
# The default output is test/out/music-spectrograms.png.
# Spectrograms + RMS envelopes of the offline music renders, one row per style.
import sys, json, wave
import numpy as np
import matplotlib
# Agg draws straight to a file, with no display needed.
matplotlib.use('Agg')
import matplotlib.pyplot as plt
# Styles named on the command line (comma separated), or every generated style.
styles = sys.argv[1].split(',') if len(sys.argv) > 1 else ['lofi', 'rhodes', 'jazzhop', 'rainkeys', 'bossa', 'felt', 'chillhop', 'pads', 'musicbox', 'harp', 'rain', 'forest', 'ocean']
# One row per style: a wide spectrogram and a narrow loudness plot.
fig, axes = plt.subplots(len(styles), 2, figsize=(14, 2.3 * len(styles)), gridspec_kw={'width_ratios': [3, 1]})
for i, st in enumerate(styles):
    # The WAVs are mono 16-bit; scale the samples to -1..1.
    with wave.open(f'test/out/music-{st}.wav') as w:
        sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    ax = axes[i][0]
    # 1024-sample windows overlapping by 768; the colour scale spans -120 to -20 dB.
    ax.specgram(x, NFFT=1024, Fs=sr, noverlap=768, cmap='magma', vmin=-120, vmax=-20)
    ax.set_ylim(0, 8000); ax.set_ylabel(st + '\nHz'); ax.set_xlim(0, len(x) / sr)
    # Loudness envelope: the RMS of each 1/20-second block in dB relative to full scale (dBFS).
    hop = sr // 20
    env = [20 * np.log10(np.sqrt(np.mean(x[k:k + hop] ** 2)) + 1e-9) for k in range(0, len(x) - hop, hop)]
    axes[i][1].plot(np.arange(len(env)) / 20, env, lw=0.8); axes[i][1].set_ylim(-70, -5); axes[i][1].set_ylabel('dBFS'); axes[i][1].grid(alpha=0.3)
axes[-1][0].set_xlabel('seconds'); axes[-1][1].set_xlabel('seconds')
plt.tight_layout(); plt.savefig(sys.argv[2] if len(sys.argv) > 2 else 'test/out/music-spectrograms.png', dpi=72)
print('saved test/out/music-spectrograms.png')
