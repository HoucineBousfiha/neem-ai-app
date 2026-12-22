"""Cut the neem sprig out of the v3 splash video (frame at t = 0.55, where it hangs at rest) as an
RGBA layer: the flat background becomes transparent, the soft shadow stays as a translucent shade.
Usage: extract_sprig.py light|dark video.mp4 out.png"""
import subprocess, sys
import numpy as np
from PIL import Image
mode, video, out = sys.argv[1:4]
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", "0.55", "-i", video, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
img = np.frombuffer(raw, np.uint8).reshape(1920, 1080, 3).astype(np.float32)
bg = np.median(img[1700:1900, 50:1030].reshape(-1, 3), axis=0)
dist = np.linalg.norm(img - bg, axis=-1)
alpha = np.clip((dist - 5) / 45, 0, 1)
# Only the sprig: everything above the leaflet tip (the dew drop hangs below it).
TIP_Y = 444
alpha[TIP_Y:] = 0
alpha[TIP_Y - 6:TIP_Y] *= np.linspace(1, 0, 6)[:, None]
fg = bg + (img - bg) / np.maximum(alpha, 1e-3)[..., None]
rgba = np.dstack([np.clip(fg, 0, 255), alpha * 255]).astype(np.uint8)
Image.fromarray(rgba, "RGBA").save(out)
print(mode, "bg", bg)
