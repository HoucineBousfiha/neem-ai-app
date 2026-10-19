"""Split the Neem hero background into transparent leaf layers + a clean base plate.

Every layer is full-canvas (same size as the source) so they stack 1:1 with the base.
At rest (no transform), base + layers recomposes to the original image.
"""
import cv2
import numpy as np
from pathlib import Path

SRC = Path("src.png")
OUT = Path("out/layers")
OUT.mkdir(parents=True, exist_ok=True)

img = cv2.imread(str(SRC), cv2.IMREAD_UNCHANGED)[..., :3]
H, W = img.shape[:2]
f = img.astype(np.float32)

# ---------- 1. alpha = how far each pixel is from the clean cream background ----------
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
L, A, B = lab[..., 0], lab[..., 1] - 128, lab[..., 2] - 128
green = (np.maximum(0, -(A + 0.3)) + np.maximum(0, B - 7.5) * 0.35
         + np.maximum(0, 238 - L) * 0.06)
green = cv2.GaussianBlur(green, (0, 0), 1.2)
green_alpha = np.clip((green - 1.2) / 12.0, 0, 1)

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def ell(cx, cy, rx, ry):
    return ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
ripple_in = 1 - np.clip((ell(1080, 805, 285, 125) - 0.8) / 0.4, 0, 1)
drops = np.zeros_like(xx)
for cx, cy, rx, ry in [(1150, 668, 34, 40), (1148, 722, 12, 12), (1150, 758, 30, 34),
                       (1150, 900, 34, 30), (1150, 600, 10, 50)]:
    drops = np.maximum(drops, 1 - np.clip((ell(cx, cy, rx, ry) - 0.8) / 0.6, 0, 1))
ripple_in = cv2.GaussianBlur(ripple_in, (0, 0), 8)
drops = cv2.GaussianBlur(drops, (0, 0), 3)

def estimate_bg(known):
    # coarse-to-fine: widest kernel everywhere, finer kernels override where they have support
    # done at 1/8 resolution (the cream is very low-frequency), then upscaled
    s = 8
    fs = cv2.resize(f * known[..., None], (W // s, H // s), interpolation=cv2.INTER_AREA)
    ks = cv2.resize(known, (W // s, H // s), interpolation=cv2.INTER_AREA)
    out = None
    for sig in (320, 140, 60):
        num = cv2.GaussianBlur(fs, (0, 0), sig / s, borderType=cv2.BORDER_REFLECT)
        den = cv2.GaussianBlur(ks, (0, 0), sig / s, borderType=cv2.BORDER_REFLECT)[..., None]
        est = num / np.maximum(den, 1e-5)
        if out is None:
            out = est
        else:
            w = np.clip(den / 0.35, 0, 1)
            out = est * w + out * (1 - w)
    return cv2.resize(out, (W, H), interpolation=cv2.INTER_CUBIC)

known = (green_alpha < 0.01).astype(np.float32)
for it in range(3):
    bg = estimate_bg(known)
    bg_lab = cv2.cvtColor(np.clip(bg, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    dE = np.sqrt(((lab - bg_lab) ** 2).sum(-1))
    dE = cv2.GaussianBlur(dE, (0, 0), 1.0)
    dev_alpha = np.clip((dE - 2.2) / 13.0, 0, 1)
    # grow slightly so leaf halos/highlights go with the leaves
    dev_alpha = np.maximum(dev_alpha, cv2.GaussianBlur(dev_alpha, (0, 0), 3) * 0.6)
    known = ((dev_alpha < 0.01) | (ripple_in > 0.5)).astype(np.float32) * (green_alpha < 0.05)

alpha = dev_alpha * (1 - ripple_in) + green_alpha * ripple_in * 0.9
# fill small holes (bokeh highlights inside foliage) so they travel with the leaves
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))
closed = cv2.morphologyEx(alpha.astype(np.float32), cv2.MORPH_CLOSE, k)
closed = cv2.GaussianBlur(closed, (0, 0), 2)
alpha = np.maximum(alpha, closed * (1 - ripple_in))
alpha = np.clip(alpha, 0, 1)

# base plate: original where no leaf, estimated cream under leaves
m = cv2.GaussianBlur(np.clip(alpha * 60, 0, 1), (0, 0), 1.5)[..., None]
base = f * (1 - m) + bg * m
# a whisper of grain so the filled areas don't band
rng = np.random.default_rng(7)
base += rng.normal(0, 0.9, base.shape).astype(np.float32) * m
base = np.clip(base, 0, 255)

# ---------- 3. un-mix leaf colour so layer-over-base == original ----------
# raise alpha just enough that the un-mixed colour stays in 0..255 (=> exact recomposition)
need_dark = ((base - f) / np.maximum(base, 1)).max(-1)
need_light = ((f - base) / np.maximum(255 - base, 1)).max(-1)
alpha = np.maximum(alpha, np.clip(np.maximum(need_dark, need_light), 0, 1) * (m[..., 0] > 0.999))
a3 = alpha[..., None]
leaf = (f - (1 - a3) * base) / np.maximum(a3, 1e-3)
leaf = np.clip(leaf, 0, 255)

# ---------- 4. split into depth groups (soft-edged region weights) ----------
def ramp(v, lo, hi):
    return np.clip((v - lo) / (hi - lo), 0, 1)

# Wide feathered splits. Layers are listed in DOM stacking order (bottom -> top) and each
# layer's alpha is computed from the cumulative coverage, so base + layers is still exact at rest
# while the moving edges are soft gradients instead of straight cuts.
right = ramp(xx, 560, 760)          # open cream between the two sides
lower_left = ramp(yy, 360, 520)     # open cream between the two left clusters
# the right-hand foliage is one continuous opaque mass, so it stays a single layer

groups = [  # stacking order, bottom -> top (must match LEAF_LAYERS in the JS)
    ("leaf-left-top",    (1 - right) * (1 - lower_left)),
    ("leaf-left-bottom", (1 - right) * lower_left),
    ("leaf-right",       right),
]

cv2.imwrite(str(OUT / "base.png"), base.astype(np.uint8))
cv2.imwrite(str(OUT / "base.webp"), base.astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
cv2.imwrite(str(OUT / "base.jpg"), base.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])

cum_prev = np.zeros_like(alpha)
leaf_layers = []
for name, g in groups:
    cum = cum_prev + alpha * g
    ga = np.clip((cum - cum_prev) / np.maximum(1 - cum_prev, 1e-4), 0, 1)
    cum_prev = cum
    rgba = np.dstack([leaf, ga * 255]).astype(np.uint8)
    # fill the area behind the water drop so no hole shows when the layer moves
    hole = (drops > 0.9).astype(np.uint8) * 255
    if True:
        ring = cv2.dilate(hole, np.ones((25, 25), np.uint8)) & ~hole
        if ga[ring > 0].max() > 0.01:
            rgba[..., :3] = cv2.inpaint(rgba[..., :3], hole, 9, cv2.INPAINT_TELEA)
            rgba[..., 3] = cv2.inpaint(rgba[..., 3], hole, 9, cv2.INPAINT_TELEA)
    rgba[ga < 1 / 255] = 0
    leaf_layers.append(rgba.copy())
    cv2.imwrite(str(OUT / f"{name}.png"), rgba)
    cv2.imwrite(str(OUT / f"{name}.webp"), rgba, [cv2.IMWRITE_WEBP_QUALITY, 88])

# ---------- 5. water layer (drop + ripple), drawn ABOVE the leaves ----------
# It fades out together with the leaves, so the hidden state is a clean cream plate.
water_region = np.maximum(1 - np.clip((ell(1080, 805, 330, 150) - 0.75) / 0.5, 0, 1), drops)
water_region = np.maximum(water_region, 1 - np.clip((ell(1150, 640, 40, 140) - 0.6) / 0.6, 0, 1))  # falling trail
water_region = cv2.GaussianBlur(water_region.astype(np.float32), (0, 0), 6)

# clean plate: cream everywhere the water was
base = base * (1 - water_region[..., None]) + bg * water_region[..., None]
base = np.clip(base + rng.normal(0, 0.9, base.shape).astype(np.float32) * water_region[..., None], 0, 255)

# composite of clean base + leaves, then solve the water layer so the result equals the original
X = base.copy()
for rgba in leaf_layers:
    la = rgba[..., 3:].astype(np.float32) / 255
    X = rgba[..., :3].astype(np.float32) * la + X * (1 - la)
diff = np.abs(f - X).max(-1)
wa = np.clip(diff / 10.0, 0, 1)
need_dark = ((X - f) / np.maximum(X, 1)).max(-1)
need_light = ((f - X) / np.maximum(255 - X, 1)).max(-1)
wa = np.maximum(wa, np.clip(np.maximum(need_dark, need_light), 0, 1))
wa = wa * (water_region > 0.01)
wc = np.clip((f - (1 - wa[..., None]) * X) / np.maximum(wa[..., None], 1e-3), 0, 255)
water = np.dstack([wc, wa * 255]).astype(np.uint8)
water[wa < 1 / 255] = 0
cv2.imwrite(str(OUT / "water.png"), water)
cv2.imwrite(str(OUT / "water.webp"), water, [cv2.IMWRITE_WEBP_QUALITY, 92])

b8 = base.astype(np.uint8)
cv2.imwrite(str(OUT / "base.png"), b8)
cv2.imwrite(str(OUT / "base.webp"), b8, [cv2.IMWRITE_WEBP_QUALITY, 90])
cv2.imwrite(str(OUT / "base.jpg"), b8, [cv2.IMWRITE_JPEG_QUALITY, 90])

np.save("alpha.npy", alpha)
print("done", W, H)
