"""Neem splash v4 (marketplace mark): the same scene as v3 (render2.py). Dew gathers on a neem leaf,
drips, lands with a ripple, and the drop splits into the mark's three leaves. The bottles then rise
behind the leaves, the crescent sweeps around them, and NEEM and its tagline settle in below.

Usage: render3.py light|dark out.mp4             -> encodes video (+ _first/_last png)
       render3.py light|dark - prevdir t1,t2,..  -> preview PNGs
Needs: sprig-light.png / sprig-dark.png (the neem sprig at rest, cut from the v3 video by
extract_sprig.py), mark-layers.json (the mark, from design/new Logo/rebuild) and the app's fonts.
"""
import json
import math
import os
import re
import subprocess
import sys

import numpy as np
import skia
from PIL import Image
from scipy.ndimage import distance_transform_edt

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.environ.get("NEEM_FONTS", os.path.join(HERE, "../../node_modules/@expo-google-fonts"))
MODE, OUT = sys.argv[1], sys.argv[2]
PREV = sys.argv[3] if len(sys.argv) > 3 else None
W, H, FPS, DUR = 1080, 1920, 60, 2.75
NF = int(round(FPS * DUR))


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def sk(c, a=1.0):
    return skia.Color4f(float(c[0]), float(c[1]), float(c[2]), float(a))


# ---------- palette: the mark's tokens (src/theme/colors.ts, mark*) ----------
if MODE == "light":
    BG = hexc("#F1EDE2"); BOTTLE = hexc("#0B3A24")
    LEAF_HI, LEAF_LO = hexc("#86BF74"), hexc("#1F6B40")
    MOON_HI, MOON_LO = hexc("#2E7A45"), hexc("#0B3A24")
    WORD = hexc("#0B3A24"); TAG = hexc("#3D6B47")
    TINT, RIM, GLOW = hexc("#A9C29A"), hexc("#1F4A33"), hexc("#FFFFFF")
    RIPPLE = hexc("#3D6B47"); SHADOW = 0.11
else:
    BG = hexc("#1F4A33"); BOTTLE = hexc("#F5EEDC")
    LEAF_HI, LEAF_LO = hexc("#BFE0A2"), hexc("#4E9A5C")
    MOON_HI, MOON_LO = hexc("#C9E4AE"), hexc("#7DB874")
    WORD = hexc("#F5EEDC"); TAG = hexc("#B9CC9F")
    TINT, RIM, GLOW = hexc("#B9CC9F"), hexc("#F5EEDC"), hexc("#F5EEDC")
    RIPPLE = hexc("#B9CC9F"); SHADOW = 0.0

# ---------- layout: the v3 vertical lockup, with the new mark and type ----------
MARK = 340.0
S = MARK / 240.0                      # the mark's 8..248 box
K_ = MARK / 132.0
GAP_MW, WORD_SIZE, WORD_LH = 20 * K_, 44 * K_, 52 * K_
GAP_WT, TAG_SIZE = 7 * K_, 10 * K_
TF_WORD = skia.Typeface.MakeFromFile(os.path.join(FONTS, "playfair-display/600SemiBold/PlayfairDisplay_600SemiBold.ttf"))
TF_TAG = skia.Typeface.MakeFromFile(os.path.join(FONTS, "inter/500Medium/Inter_500Medium.ttf"))
F_WORD = skia.Font(TF_WORD, WORD_SIZE); F_TAG = skia.Font(TF_TAG, TAG_SIZE)
for f in (F_WORD, F_TAG):
    f.setSubpixel(True); f.setEdging(skia.Font.Edging.kAntiAlias); f.setHinting(skia.FontHinting.kNone)
mw, mt = F_WORD.getMetrics(), F_TAG.getMetrics()
TAG_LH = -mt.fAscent + mt.fDescent
GROUP_H = MARK + GAP_MW + WORD_LH + GAP_WT + TAG_LH
TOP = 940 - GROUP_H / 2
MCX, MCY = 540.0, TOP + MARK / 2
WORD_BASE = TOP + MARK + GAP_MW + (WORD_LH - (-mw.fAscent + mw.fDescent)) / 2 - mw.fAscent
TAG_BASE = TOP + MARK + GAP_MW + WORD_LH + GAP_WT - mt.fAscent
WORD_TRACK, TAG_TRACK = 0.12 * WORD_SIZE, 0.22 * TAG_SIZE
WORD_TEXT, TAG_TEXT = "NEEM", "SKINCARE MARKETPLACE"


def u2p(x, y):
    return np.array([MCX + (x - 128) * S, MCY + (y - 128) * S])


LOGO_M = skia.Matrix.Translate(MCX - 128 * S, MCY - 128 * S); LOGO_M.preScale(S, S)


def svg_path(d):
    """Absolute M L H V C Q Z (what the mark and fontTools write)."""
    p = skia.Path()
    toks = re.findall(r"[MLHVCQZ]|-?\d*\.?\d+(?:e-?\d+)?", d)
    i, cmd, cur = 0, None, (0.0, 0.0)

    def num():
        nonlocal i
        v = float(toks[i]); i += 1
        return v
    while i < len(toks):
        if re.match(r"[MLHVCQZ]", toks[i]):
            cmd = toks[i]; i += 1
            if cmd == "Z":
                p.close(); continue
        if cmd == "M":
            cur = (num(), num()); p.moveTo(*cur); cmd = "L"
        elif cmd == "L":
            cur = (num(), num()); p.lineTo(*cur)
        elif cmd == "H":
            cur = (num(), cur[1]); p.lineTo(*cur)
        elif cmd == "V":
            cur = (cur[0], num()); p.lineTo(*cur)
        elif cmd == "C":
            a = [num() for _ in range(6)]; p.cubicTo(*a); cur = (a[4], a[5])
        elif cmd == "Q":
            a = [num() for _ in range(4)]; p.quadTo(*a); cur = (a[2], a[3])
    return p


LAY = json.load(open(os.path.join(HERE, "mark-layers.json")))


def screen(name):
    p = svg_path(LAY[name]); p.transform(LOGO_M); return p


P_BIG, P_LOWER, P_UPPER = screen("big"), screen("lower"), screen("upper")
P_DROPPER, P_PUMP, P_MOON = screen("dropper"), screen("pump"), screen("crescent")
P_LEAF_SHADOW = screen("leafShadow")
# Where a rising bottle may show: above the bowl's centre line, or inside the bowl (never below it).
_bowl = skia.Path(); _bowl.addCircle(128, 124, 116); _bowl.addRect(skia.Rect(-400, -400, 700, 124))
_bowl.setFillType(skia.PathFillType.kWinding); _bowl.transform(LOGO_M)
P_BOTTLE_ROOM = _bowl
MOON_C = u2p(127.33, 106.2)

# ---------- easing ----------
def clamp(x, a=0.0, b=1.0): return min(max(x, a), b)
def seg(t, a, b): return clamp((t - a) / (b - a))
def smooth(x): return x * x * (3 - 2 * x)
def out_cubic(x): return 1 - (1 - x) ** 3
def in_out(x): return 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2
def spring(x, f=3.9, z=5.6):
    x = clamp(x)
    if x >= 1: return 1.0
    v = 1 - math.exp(-z * x) * math.cos(f * x); return v + (1 - v) * x ** 6


# ---------- ROI grid for the liquid ----------
X0, X1, Y0, Y1 = 100, 980, 280, 1180
yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32) + 0.5


def exact_sdf(path, ss=3):
    """Signed distance (px) of a skia path on the ROI grid (supersampled EDT)."""
    w, h = (X1 - X0) * ss, (Y1 - Y0) * ss
    surf = skia.Surface(w, h)
    with surf as c:
        c.clear(skia.ColorBLACK); c.scale(ss, ss); c.translate(-X0, -Y0)
        c.drawPath(path, skia.Paint(Color=skia.ColorWHITE, AntiAlias=False))
    m = surf.makeImageSnapshot().toarray()[..., 0] > 127
    d = (distance_transform_edt(~m) - distance_transform_edt(m)) / ss
    return d.reshape(Y1 - Y0, ss, X1 - X0, ss).mean((1, 3)).astype(np.float32)


SD_LEAVES = [exact_sdf(p) for p in (P_BIG, P_LOWER, P_UPPER)]
# Where each leaf's bud travels to, and how big it grows (mark units → px).
BUDS = [(u2p(92, 184), 50 * S, 0.00), (u2p(214, 178), 22 * S, 0.08), (u2p(204, 140), 19 * S, 0.14)]

# The leaves' gradient on the ROI, as on the vector leaves (40,90 → 200,250 in mark units).
_g0, _g1 = u2p(40, 90), u2p(200, 250)
_gd = _g1 - _g0
GRAD_K = np.clip(((xx - _g0[0]) * _gd[0] + (yy - _g0[1]) * _gd[1]) / (_gd @ _gd), 0, 1)[..., None]
LEAF_FLAT = LEAF_HI * (1 - GRAD_K) + LEAF_LO * GRAD_K


def smin(a, b, k):
    if k <= 1e-3: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def circ(cx, cy, r, px=None, py=None):
    px = xx if px is None else px; py = yy if py is None else py
    return np.hypot(px - cx, py - cy) - r


def uneven_capsule(px, py, r1, r2, h):
    """Bottom circle r1 at origin, r2 at height h upward (screen y down)."""
    px = np.abs(px); py = -py
    if h < 1e-3: return np.hypot(px, py) - r1
    b = (r1 - r2) / h; a = math.sqrt(max(1 - b * b, 1e-6))
    k = -b * px + a * py
    return np.where(k < 0, np.hypot(px, py) - r1,
                    np.where(k > a * h, np.hypot(px, py - h) - r2, a * px + b * py - r1))


# ---------- the neem sprig (the v3 sprig at rest at t = 0.55, moved by the v3 motion) ----------
SPRIG = np.asarray(Image.open(os.path.join(HERE, f"sprig-{MODE}.png")).convert("RGBA")).copy()
SPRIG_IMG = skia.Image.fromarray(SPRIG, colorType=skia.ColorType.kRGBA_8888_ColorType)
PIVOT = np.array([1180.0, -260.0])
TIP_REST = np.array([534.62, 447.12])
T_REL, T_LAND = 0.86, 1.13


def sprig_angle(t):
    load = 0.9 * smooth(seg(t, 0.25, T_REL))
    rec = 0.0
    if t >= T_REL:
        dt = t - T_REL; load *= math.exp(-dt / 0.05)
        rec = -1.6 * math.exp(-dt / 0.22) * math.sin(2 * math.pi * dt / 0.42)
    enter = -3.0 * (1 - out_cubic(seg(t, 0.0, 0.62)))
    return load + rec + enter


REST_ANGLE = sprig_angle(0.55)


def sprig_matrix(t):
    m = skia.Matrix()
    lift = -70 * (1 - out_cubic(seg(t, 0.0, 0.55))) - 60 * in_out(seg(t, 1.30, 1.90))
    m.preTranslate(0, lift)
    m.preRotate(sprig_angle(t) - REST_ANGLE, PIVOT[0], PIVOT[1])
    return m


def sprig_alpha(t): return smooth(seg(t, 0.02, 0.36)) * (1 - smooth(seg(t, 1.28, 1.82)))


def tip_at(t):
    p = sprig_matrix(t).mapXY(*TIP_REST); return np.array([p.fX, p.fY])


# ---------- liquid ----------
RD = 54.0
LAND = u2p(122, 196)
DONE = 1.66   # the liquid has locked onto the leaves


def scene(t):
    """(sdf, leaf mix or None, appear)"""
    tip = tip_at(t)
    if t < T_REL:
        g = out_cubic(seg(t, 0.24, 0.80))
        r = max(RD * (0.12 + 0.88 * g), 1.0)
        sag = r * (0.95 + 0.25 * smooth(seg(t, 0.55, T_REL)))
        cx, cy = tip[0], tip[1] + sag
        return uneven_capsule(xx - cx, yy - cy, r, 2.2, sag), None, smooth(seg(t, 0.24, 0.34))
    if t < T_LAND + 0.12:
        f = seg(t, T_REL, T_LAND)
        r = RD
        cy0 = tip[1] + r * 1.2
        if t < T_LAND:
            cy = cy0 + (LAND[1] - cy0) * f * f
            h = r * (1.20 + 0.25 * f ** 2); r2 = r * 0.05
            sx = 1 - 0.05 * f ** 2
        else:
            cy = LAND[1]; q = out_cubic(seg(t, T_LAND, T_LAND + 0.12))
            h = r * 1.45 * (1 - q); r2 = max(r * (0.05 + 0.95 * q), r - 0.97 * h)
            sx = 1.0
        dt = t - T_LAND
        if dt > 0: sx = 1 + 0.18 * math.exp(-dt / 0.07) * math.cos(2 * math.pi * dt / 0.2)
        sy = 1 / sx
        base = cy + r
        px = (xx - LAND[0]) / sx; py = (yy - base) / sy + r
        d = uneven_capsule(px, py, r, r2, h) * min(sx, sy)
        bead_r = 7.0 * (1 - smooth(seg(t, 1.20, 1.60)))
        if bead_r > 0.3:
            d = smin(d, circ(tip[0], tip[1] + 4, bead_r), 26 * (1 - seg(t, T_REL, T_REL + 0.08)))
        return d, None, 1.0
    # ---- the drop buds into the three leaves
    u = seg(t, T_LAND + 0.04, DONE)
    dt = t - T_LAND
    wob = 0.18 * math.exp(-dt / 0.07) * math.cos(2 * math.pi * dt / 0.2)
    sx = 1 + wob; sy = 1 / sx
    gx = LAND[0] + (xx - LAND[0]) / sx; gy = LAND[1] + (yy - LAND[1]) / sy
    kab = 70 * (1 - smooth(seg(u, 0.0, 0.6)))
    w = smooth(seg(u, 0.30, 0.86))
    ds = []
    for (C, R, lag), SD in zip(BUDS, SD_LEAVES):
        go = spring(seg(u, lag, 0.62 + lag * 0.5))
        rr = RD * 0.62 + (R - RD * 0.62) * out_cubic(seg(u, lag, 0.5 + lag))
        cc = LAND + (C - LAND) * go
        blob = circ(cc[0], cc[1], rr, gx, gy) * min(sx, sy)
        ds.append(blob * (1 - w) + SD * w)
    d = smin(smin(ds[0], ds[1], kab), ds[2], kab)
    return d, smooth(seg(t, 1.32, DONE)), 1.0


LDIR = np.array([-0.45, -0.75, 0.55]); LDIR /= np.linalg.norm(LDIR)
HV = LDIR + np.array([0, 0, 1.0]); HV /= np.linalg.norm(HV)


def shade(roi, d, mix, appear, lens=0.0):
    alpha = np.clip(0.5 - d, 0, 1) * appear
    din = np.clip(-d, 0, None)
    m = mix or 0.0
    T = 46.0 * (1 - m) + 16.0 * m
    hgt = np.sqrt(np.clip(1 - (1 - np.minimum(din / T, 1)) ** 2, 0, 1))
    gy, gx = np.gradient(hgt)
    n = np.stack([-gx * T * 0.9, -gy * T * 0.9, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    spec = np.clip(n @ HV, 0, 1) ** 28
    edge = (1 - hgt)[..., None]
    caust = (np.clip(-(n[..., 0] * LDIR[0] + n[..., 1] * LDIR[1]) * 2.2, 0, 1) * hgt)[..., None]
    behind = roi
    body = behind * 0.93 + TINT * 0.07 if MODE == "light" else behind * 0.70 + TINT * 0.30
    rimk = edge ** 2.4 * (0.80 if MODE == "light" else 0.55)
    down = np.clip(n[..., 1] * 1.6 + 0.15, 0, 1)[..., None] * hgt[..., None] ** 0.5
    LEAFC = hexc("#4E7F3A") if MODE == "light" else hexc("#6F9A55")
    body = body * (1 - down * lens) + LEAFC * (down * lens)
    drop = body * (1 - rimk) + RIM * rimk
    drop = drop + (GLOW - drop) * np.clip(caust * 0.55, 0, 1)
    hl = np.clip((n[..., 0] * -0.55 + n[..., 1] * -0.78 - 0.42) / 0.08, 0, 1) * np.clip((hgt - 0.62) / 0.12, 0, 1)
    drop = drop + (1 - drop) * np.clip(spec * 0.55 + hl * 0.95, 0, 1)[..., None]
    if mix:
        drop = drop * (1 - m) + LEAF_FLAT * m
    return drop, alpha


def ripples(t):
    out = np.zeros(xx.shape, np.float32)
    rad = np.hypot(xx - LAND[0], yy - (LAND[1] + 26))
    for t0, amp in ((T_LAND, 0.20), (T_LAND + 0.11, 0.10)):
        p = seg(t, t0, t0 + 0.75)
        if 0 < p < 1:
            r = RD * 0.9 + 300 * out_cubic(p); width = 1.4 + 1.2 * p
            out += amp * (1 - p) ** 2 * np.clip(1 - np.abs(rad - r) / width, 0, 1)
    return out[..., None]


# ---------- vector parts ----------
def leaf_paint(alpha=1.0):
    return skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeLinear(
        [skia.Point(*_g0), skia.Point(*_g1)], [skia.Color4f(*LEAF_HI, alpha).toColor(), skia.Color4f(*LEAF_LO, alpha).toColor()]))


def draw_bottles(c, t):
    for path, a, b in ((P_DROPPER, 1.58, 2.02), (P_PUMP, 1.68, 2.12)):
        k = spring(seg(t, a, b), f=4.4, z=6.2)
        if k <= 0: continue
        c.save()
        c.clipPath(P_BOTTLE_ROOM, skia.ClipOp.kIntersect, True)
        c.clipPath(P_LEAF_SHADOW, skia.ClipOp.kDifference, True)
        c.translate(0, (1 - k) * 170)
        c.drawPath(path, skia.Paint(AntiAlias=True, Color4f=sk(BOTTLE)))
        c.restore()


def draw_moon(c, t):
    k = in_out(seg(t, 1.70, 2.22))
    if k <= 0: return
    c.save()
    start = 130.0
    sweep = ((310.0 - start) % 360 + 4) * k
    R = 260
    wedge = skia.Path()
    wedge.moveTo(*MOON_C)
    wedge.arcTo(skia.Rect(MOON_C[0] - R, MOON_C[1] - R, MOON_C[0] + R, MOON_C[1] + R), start, sweep, False)
    wedge.close()
    c.clipPath(wedge, skia.ClipOp.kIntersect, True)
    g0, g1 = u2p(40, 20), u2p(200, 120)
    c.drawPath(P_MOON, skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeLinear(
        [skia.Point(*g0), skia.Point(*g1)], [sk(MOON_HI).toColor(), sk(MOON_LO).toColor()])))
    c.restore()


def tracked(c, text, font, track, base, paint):
    adv = [font.measureText(ch) for ch in text]
    tot = sum(adv) + track * (len(adv) - 1)
    x = MCX - tot / 2
    for ch, aw in zip(text, adv):
        c.drawString(ch, x, base, font, paint); x += aw + track


def draw_text(c, t):
    a = out_cubic(seg(t, 1.98, 2.38)); rise = 22 * (1 - out_cubic(seg(t, 1.98, 2.44)))
    if a > 0:
        tracked(c, WORD_TEXT, F_WORD, WORD_TRACK, WORD_BASE + rise, skia.Paint(AntiAlias=True, Color4f=sk(WORD, a)))
    a2 = out_cubic(seg(t, 2.10, 2.48)); rise2 = 14 * (1 - out_cubic(seg(t, 2.10, 2.52)))
    if a2 > 0:
        tracked(c, TAG_TEXT, F_TAG, TAG_TRACK, TAG_BASE + rise2, skia.Paint(AntiAlias=True, Color4f=sk(TAG, a2)))


def draw_sprig(c, t):
    a = sprig_alpha(t)
    if a <= 0: return
    c.save(); c.concat(sprig_matrix(t))
    c.drawImage(SPRIG_IMG, 0, 0, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kNone),
                skia.Paint(AntiAlias=True, Alphaf=a))
    c.restore()


def frame(t):
    rgba = np.empty((H, W, 4), np.uint8)
    rgba[..., :3] = np.round(BG * 255).astype(np.uint8); rgba[..., 3] = 255
    surf = skia.Surface(rgba)
    with surf as c:
        draw_sprig(c, t)
        draw_moon(c, t)
        draw_bottles(c, t)
        if t >= DONE:
            for p in (P_UPPER, P_LOWER, P_BIG):
                c.drawPath(p, leaf_paint())
    if t < DONE and t > 0:
        img = rgba[..., :3].astype(np.float32) / 255
        roi = img[Y0:Y1, X0:X1]
        d, mix, appear = scene(t)
        if SHADOW > 0 and appear > 0 and t > 0.8:
            off = 14
            ds = np.empty_like(d); ds[off:] = d[:-off]; ds[:off] = d[:1]
            land = smooth(seg(t, T_LAND - 0.08, T_LAND + 0.02))
            m = mix or 0.0
            sh = np.exp(-np.clip(ds, 0, None) / 16.0) * SHADOW * land * (1 - m)
            fall = seg(t, T_REL, T_LAND)
            rg = np.hypot((xx - LAND[0]) / 1.25, yy - (LAND[1] + 22)) / (RD * 0.9)
            sh = sh + np.exp(-rg ** 2) * 0.07 * fall ** 2 * (1 - land)
            roi *= (1 - sh[..., None])
        rp = ripples(t)
        roi[:] = roi * (1 - rp) + RIPPLE * rp
        lens = 0.42 * (1 - 0.6 * smooth(seg(t, T_REL, T_LAND))) * (1 - smooth(seg(t, T_LAND + 0.1, 1.5)))
        col, alpha = shade(roi.copy(), d, mix, appear, lens)
        a = alpha[..., None]
        roi[:] = roi * (1 - a) + col * a
        rgba[..., :3] = np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8)
    elif t >= DONE:
        # Ripples still spreading past the leaves.
        rp = ripples(t)
        if rp.max() > 0:
            img = rgba[..., :3].astype(np.float32) / 255
            roi = img[Y0:Y1, X0:X1]
            under = np.clip(0.5 - np.minimum(np.minimum(*SD_LEAVES[:2]), SD_LEAVES[2]), 0, 1)[..., None]
            rp = rp * (1 - under)
            roi[:] = roi * (1 - rp) + RIPPLE * rp
            rgba[..., :3] = np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8)
    with surf as c:
        draw_text(c, t)
    return rgba[..., :3].copy()


if __name__ == "__main__":
    if PREV:
        os.makedirs(PREV, exist_ok=True)
        for ts in [float(x) for x in sys.argv[4].split(",")]:
            Image.fromarray(frame(ts)).save(f"{PREV}/{MODE}_{ts:.2f}.png")
        sys.exit()
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
        "-c:v", "libx264", "-preset", "veryslow", "-crf", "16", "-profile:v", "high", "-level", "4.2",
        "-tune", "film", "-g", str(NF), "-bf", "2",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
        "-movflags", "+faststart", "-an", OUT], stdin=subprocess.PIPE)
    for i in range(NF):
        f = frame(i / FPS)
        ff.stdin.write(f.tobytes())
        if i == 0: Image.fromarray(f).save(OUT.replace(".mp4", "_first.png"))
        if i == NF - 1: Image.fromarray(f).save(OUT.replace(".mp4", "_last.png"))
    ff.stdin.close(); ff.wait()
