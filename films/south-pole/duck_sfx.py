"""Duck the effects bus under the narration: about -6 dB while the voice speaks, full level in the gaps."""
import sys, subprocess, numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d
voice, sfx_in, sfx_out = sys.argv[1:4]
depth_db = float(sys.argv[4]) if len(sys.argv) > 4 else 6.0
sr, s = wavfile.read(sfx_in)
s = s.astype(np.float32) / (32768.0 if s.dtype == np.int16 else (2**31 if s.dtype == np.int32 else 1.0))
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", voice, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
v = np.frombuffer(raw, np.float32)
n = len(s); v = np.pad(v, (0, max(0, n - len(v))))[:n]
hop = sr // 100                                         # 10 ms frames
frames = len(v) // hop
rms = np.sqrt(np.mean(v[:frames * hop].reshape(frames, hop) ** 2, axis=1) + 1e-12)
active = (20 * np.log10(rms) > -38).astype(np.float32)
active = maximum_filter1d(active, size=25)              # bridge short gaps between words (250 ms)
g_target = 1 - active * (1 - 10 ** (-depth_db / 20))
g = np.empty_like(g_target); cur = 1.0
for i, x in enumerate(g_target):                      # attack 30 ms, release 300 ms
    k = 0.3 if x < cur else 0.033
    cur += (x - cur) * k; g[i] = cur
gain = np.repeat(g, hop); gain = np.pad(gain, (0, n - len(gain)), mode="edge")
out = s * (gain[:, None] if s.ndim == 2 else gain)
wavfile.write(sfx_out, sr, out.astype(np.float32))
print(f"ducked sfx -> {sfx_out}: voice active {active.mean()*100:.0f}% of the time, -{depth_db} dB under it")
