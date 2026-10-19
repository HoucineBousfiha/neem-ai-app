"""Render a preview MP4 of the hero leaves motion (same math as neem-hero-leaves.js)."""
import math, subprocess
import cv2
import numpy as np
from pathlib import Path

W, H, FPS = 1280, 720, 30
L = Path("out/layers")
FR = Path("frames"); FR.mkdir(exist_ok=True)
for p in FR.glob("*.png"): p.unlink()

LAYERS = [
    ("leaf-left-top",    (0, 0),   dict(x=-38, y=-30, r=-10, s=1.08), 0,   1.0,  (0.8, 9)),
    ("leaf-left-bottom", (0, 1),   dict(x=-36, y=30,  r=8,   s=1.08), 160, 1.15, (0.9, 8)),
    ("leaf-right",       (1, 0.6), dict(x=42,  y=6,   r=-6,  s=1.10), 80,  1.05, (0.7, 10)),
]

def cover(img):
    h, w = img.shape[:2]
    sc = max(W / w, H / h)
    r = cv2.resize(img, (round(w * sc), round(h * sc)), interpolation=cv2.INTER_AREA)
    y0 = (r.shape[0] - H) // 2; x0 = (r.shape[1] - W) // 2
    return r[y0:y0 + H, x0:x0 + W]

base = cover(cv2.imread(str(L / "base.png"))).astype(np.float32)
imgs = {n: cover(cv2.imread(str(L / f"{n}.png"), cv2.IMREAD_UNCHANGED)).astype(np.float32) for n, *_ in LAYERS}

clamp = lambda v, a=0, b=1: min(b, max(a, v))
ease_out_quint = lambda t: 1 - (1 - t) ** 5
ease_in_out_sine = lambda t: -(math.cos(math.pi * t) - 1) / 2
def smoothstep(a, b, v):
    t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t)

def affine(origin, tx, ty, rot_deg, scale):
    ox, oy = origin[0] * W, origin[1] * H
    M = cv2.getRotationMatrix2D((ox, oy), -rot_deg, scale)  # CSS rotate is clockwise
    M[0, 2] += tx; M[1, 2] += ty
    return M

# timeline (seconds): intro, rest, scroll down, hold, scroll up, rest
T_TOTAL = 10.5
def scroll_at(t):
    if t < 4.6: return 0.0
    if t < 6.4: return ease_in_out_sine((t - 4.6) / 1.8)
    if t < 7.3: return 1.0
    if t < 9.1: return 1 - ease_in_out_sine((t - 7.3) / 1.8)
    return 0.0

water = cover(cv2.imread(str(L / "water.png"), cv2.IMREAD_UNCHANGED)).astype(np.float32)
smooth = 0.0
n = int(T_TOTAL * FPS)
for i in range(n):
    t = i / FPS
    ms = t * 1000 - 150
    smooth += (scroll_at(t) - smooth) * 0.25
    frame = base.copy()
    ks = []
    for name, origin, out, delay, depth, (sdeg, sdur) in LAYERS:
        ti = clamp((ms - delay) / 1900)
        k = max(1 - ease_out_quint(ti), clamp(smooth * depth))
        ks.append(k)
        e = ease_in_out_sine(clamp(k))
        sway = sdeg * math.sin(2 * math.pi * t / (2 * sdur)) * smoothstep(0.98, 1.0, ti)
        M = affine(origin, out["x"] / 100 * W * e, out["y"] / 100 * H * e,
                   out["r"] * e + sway, 1 + (out["s"] - 1) * e)
        lay = cv2.warpAffine(imgs[name], M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        a = lay[..., 3:] / 255 * (1 - smoothstep(0.45, 1, k))
        frame = lay[..., :3] * a + frame * (1 - a)
    kw = sum(ks) / len(ks); ew = ease_in_out_sine(clamp(kw))
    Mw = affine((0.65, 0.85), 0, 0.025 * H * ew, 0, 1 - 0.03 * ew)
    wl = cv2.warpAffine(water, Mw, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    wa = wl[..., 3:] / 255 * (1 - smoothstep(0.1, 0.65, kw))
    frame = wl[..., :3] * wa + frame * (1 - wa)
    # tiny scroll indicator so the preview reads clearly
    sp = scroll_at(t)
    label = "scroll down" if 4.6 <= t < 6.4 else "scroll up" if 7.3 <= t < 9.1 else ("page load" if t < 2.6 else "")
    out_img = frame.astype(np.uint8)
    if label:
        cv2.putText(out_img, label, (24, H - 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (40, 70, 40), 2, cv2.LINE_AA)
    cv2.rectangle(out_img, (W - 18, 20), (W - 12, H - 20), (215, 225, 215), -1)
    yb = int(20 + sp * (H - 40 - 80))
    cv2.rectangle(out_img, (W - 18, yb), (W - 12, yb + 80), (60, 100, 60), -1)
    cv2.imwrite(str(FR / f"f{i:04d}.png"), out_img)

subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(FR / "f%04d.png"),
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart",
                "out/preview/neem-hero-leaves-preview.mp4"], check=True)
print("frames", n)
