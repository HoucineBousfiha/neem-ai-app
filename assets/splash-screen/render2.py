"""Neem splash v2 — dew gathers on a neem leaf, drips, lands, and becomes the Neem logo.
Logo geometry/colors are taken verbatim from the Neem Logo System (Vertical lockup A/B).
Usage: render2.py light|dark out.mp4            -> encodes video (+ _first/_last png)
       render2.py light|dark - prevdir t1,t2,..  -> preview PNGs"""
import sys, math, os, re, subprocess
import numpy as np
import skia
from PIL import Image
from scipy.ndimage import distance_transform_edt

HERE = os.path.dirname(os.path.abspath(__file__))
MODE, OUT = sys.argv[1], sys.argv[2]
PREV = sys.argv[3] if len(sys.argv) > 3 else None
W, H, FPS, DUR = 1080, 1920, 60, 2.55
NF = int(round(FPS * DUR))

def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], float) / 255
def sk(c, a=1.0): return skia.Color4f(float(c[0]), float(c[1]), float(c[2]), float(a))

# ---------- palette: Neem Logo System, vertical lockup A (light) / B (dark) ----------
if MODE == 'light':
    BG = hexc('#F1EDE2'); FRONT = hexc('#1F4A33'); BACK = hexc('#A9C29A')
    LEAF = hexc('#3D6B47'); LEAF_STROKE = BG; VEIN = BG
    WORD = hexc('#1F4A33'); TAG = hexc('#3D6B47')
    TINT, RIM, GLOW = hexc('#A9C29A'), hexc('#1F4A33'), hexc('#FFFFFF')
    RIPPLE = hexc('#3D6B47'); SHADOW = 0.11; LEAF_SHADOW = 0.20
else:
    BG = hexc('#1F4A33'); FRONT = hexc('#F5EEDC'); BACK = hexc('#B9CC9F')
    LEAF = hexc('#3D6B47'); LEAF_STROKE = BG; VEIN = hexc('#F5EEDC')
    WORD = hexc('#F5EEDC'); TAG = hexc('#B9CC9F')
    TINT, RIM, GLOW = hexc('#B9CC9F'), hexc('#F5EEDC'), hexc('#F5EEDC')
    RIPPLE = hexc('#B9CC9F'); SHADOW = 0.0; LEAF_SHADOW = 0.35

# ---------- layout: vertical lockup scaled ×(340/132) ----------
MARK = 340.0
S = MARK / 86.0                       # viewBox 16 17 86 86
K_ = MARK / 132.0                     # lockup scale factor
GAP_MW, WORD_SIZE, WORD_LH = 18 * K_, 54 * K_, 56 * K_
GAP_WT, TAG_SIZE = 6 * K_, 10 * K_
TF_WORD = skia.Typeface.MakeFromFile(os.path.join(HERE, 'Playfair-600.ttf'))
TF_TAG = skia.Typeface.MakeFromFile('/usr/share/fonts/opentype/inter/Inter-Medium.otf')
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
TRACK = 0.22 * TAG_SIZE

def u2p(x, y): return np.array([MCX + (x - 59) * S, MCY + (y - 60) * S])
LOGO_M = skia.Matrix.Translate(MCX - 59 * S, MCY - 60 * S); LOGO_M.preScale(S, S)

# ---------- minimal absolute SVG path parser (M C A Z) ----------
def svg_path(d):
    toks = re.findall(r'[MCAZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    p = skia.Path(); i = 0; cmd = None
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        if toks[i] in 'MCAZ': cmd = toks[i]; i += 1
        if cmd == 'M': p.moveTo(num(), num()); cmd = 'L'
        elif cmd == 'C': p.cubicTo(num(), num(), num(), num(), num(), num())
        elif cmd == 'A':
            rx, ry, rotx, la, sw, x, y = [num() for _ in range(7)]
            p.arcTo(rx, ry, rotx, skia.Path.ArcSize.kLarge_ArcSize if la else skia.Path.ArcSize.kSmall_ArcSize,
                    skia.PathDirection.kCW if sw else skia.PathDirection.kCCW, x, y)
        elif cmd == 'Z': p.close(); cmd = None
        elif cmd == 'L': p.lineTo(num(), num())
    return p

PEANUT = 'M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z'
def blob_path(tx, ty):
    p = svg_path(PEANUT); m = skia.Matrix.Translate(tx, ty); m.preRotate(-42); m.preScale(1.08, 1.08)
    p.transform(m); p.transform(LOGO_M); return p
P_BACK, P_FRONT = blob_path(73, 71), blob_path(47, 49)
P_LEAF = svg_path('M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z')
P_VEIN = svg_path('M47.5 80C51.5 63 60 51 73 41.5')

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
    """signed distance (px) of a skia path on the ROI grid (supersampled EDT)."""
    w, h = (X1 - X0) * ss, (Y1 - Y0) * ss
    surf = skia.Surface(w, h)
    with surf as c:
        c.clear(skia.ColorBLACK); c.scale(ss, ss); c.translate(-X0, -Y0)
        c.drawPath(path, skia.Paint(Color=skia.ColorWHITE, AntiAlias=False))
    m = surf.makeImageSnapshot().toarray()[..., 0] > 127
    d = (distance_transform_edt(~m) - distance_transform_edt(m)) / ss
    return d.reshape(Y1 - Y0, ss, X1 - X0, ss).mean((1, 3)).astype(np.float32)
SD_BACK, SD_FRONT = exact_sdf(P_BACK), exact_sdf(P_FRONT)

def smin(a, b, k):
    if k <= 1e-3: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)
def circ(cx, cy, r, px=None, py=None):
    px = xx if px is None else px; py = yy if py is None else py
    return np.hypot(px - cx, py - cy) - r
def uneven_capsule(px, py, r1, r2, h):
    """bottom circle r1 at origin, r2 at height h upward (screen y down)."""
    px = np.abs(px); py = -py
    if h < 1e-3: return np.hypot(px, py) - r1
    b = (r1 - r2) / h; a = math.sqrt(max(1 - b * b, 1e-6))
    k = -b * px + a * py
    return np.where(k < 0, np.hypot(px, py) - r1,
           np.where(k > a * h, np.hypot(px, py - h) - r2, a * px + b * py - r1))

# ---------- the neem sprig ----------
SPRIG = Image.open(os.path.join(HERE, 'branch.png')).convert('RGBA')
SPRIG_IMG = skia.Image.fromarray(np.asarray(SPRIG).copy(), colorType=skia.ColorType.kRGBA_8888_ColorType)
TIP_SRC = np.array([1109.0, 105.0])     # terminal leaflet tip in the source image
SPRIG_ROT, SPRIG_SC = 163.0, 0.92
TIP0 = np.array([MCX, 452.0])           # where the tip hangs on screen
PIVOT = np.array([1180.0, -260.0])      # off-screen branch attachment (for sway/recoil)
T_REL, T_LAND = 0.86, 1.13              # drop release / impact

def sprig_angle(t):
    load = 0.9 * smooth(seg(t, 0.25, T_REL))                     # bends under the drop's weight
    rec = 0.0
    if t >= T_REL:
        dt = t - T_REL; load *= math.exp(-dt / 0.05)
        rec = -1.6 * math.exp(-dt / 0.22) * math.sin(2 * math.pi * dt / 0.42)
    enter = -3.0 * (1 - out_cubic(seg(t, 0.0, 0.62)))           # settles in with a soft swing
    return load + rec + enter

def sprig_matrix(t):
    m = skia.Matrix()
    ang = sprig_angle(t)
    lift = -70 * (1 - out_cubic(seg(t, 0.0, 0.55))) - 60 * in_out(seg(t, 1.30, 1.90))
    m.preTranslate(0, lift)
    m.preRotate(ang, PIVOT[0], PIVOT[1])
    m.preTranslate(TIP0[0], TIP0[1]); m.preRotate(SPRIG_ROT); m.preScale(SPRIG_SC, SPRIG_SC)
    m.preTranslate(-TIP_SRC[0], -TIP_SRC[1])
    return m
def sprig_alpha(t): return smooth(seg(t, 0.02, 0.36)) * (1 - smooth(seg(t, 1.28, 1.82)))
def tip_at(t):
    p = sprig_matrix(t).mapXY(TIP_SRC[0], TIP_SRC[1]); return np.array([p.fX, p.fY])

# ---------- liquid scene ----------
RD = 54.0              # dew drop radius
# logo blob centers / lobe geometry (meta model of the exact peanut path)
AX = np.array([math.cos(math.radians(42)), -math.sin(math.radians(42))])
LOBE_OFF, LOBE_R = 17 * 1.08 * S, 13 * 1.08 * S
K_PEANUT = 4 * (math.hypot(LOBE_OFF, 7.5 * 1.08 * S) - LOBE_R)
C_FRONT, C_BACK = u2p(47, 49), u2p(73, 71)
LAND = np.array([MCX, MCY])

def scene(t):
    """returns (sdf, per-blob brand mix arrays (front, back) or None, appear)"""
    tip = tip_at(t)
    if t < T_REL:                                   # gathering at the tip
        g = out_cubic(seg(t, 0.24, 0.80))
        r = max(RD * (0.12 + 0.88 * g), 1.0)
        sag = r * (0.95 + 0.25 * smooth(seg(t, 0.55, T_REL)))
        cx, cy = tip[0], tip[1] + sag
        d = uneven_capsule(xx - cx, yy - cy, r, 2.2, sag)
        return d, None, smooth(seg(t, 0.24, 0.34))
    if t < T_LAND + 0.12:
        # free fall with a residual bead left on the tip
        f = seg(t, T_REL, T_LAND)
        r = RD
        cy0 = tip[1] + r * 1.2
        if t < T_LAND:
            cy = cy0 + (LAND[1] - cy0) * f * f
            h = r * (1.20 + 0.25 * f ** 2) * (1 - 0.0 * f); r2 = r * 0.05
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
        # bead + pinching neck back to the tip
        bead_r = 7.0 * (1 - smooth(seg(t, 1.20, 1.60)))
        if bead_r > 0.3:
            bead = circ(tip[0], tip[1] + 4, bead_r)
            d = smin(d, bead, 26 * (1 - seg(t, T_REL, T_REL + 0.08)))
        return d, None, 1.0
    # ---- split into the two forms (skin & product)
    u = seg(t, T_LAND + 0.04, 1.86)
    dt = t - T_LAND
    wob = 0.18 * math.exp(-dt / 0.07) * math.cos(2 * math.pi * dt / 0.2)
    sx = 1 + wob; sy = 1 / sx
    gx = LAND[0] + (xx - LAND[0]) / sx; gy = LAND[1] + (yy - LAND[1]) / sy
    sep = spring(seg(u, 0.0, 0.62))
    ext = spring(seg(u, 0.20, 0.95))
    er = out_cubic(seg(u, 0.0, 0.55))
    swirl = math.radians(-28) * (1 - spring(seg(u, 0.04, 0.95)))
    kab = 60 * (1 - smooth(seg(u, 0.0, 0.5)))
    r0 = RD - K_PEANUT / 4 - kab / 4
    rr = r0 + (LOBE_R - r0) * er
    c, s_ = math.cos(swirl), math.sin(swirl)
    def R(v): return np.array([c * v[0] - s_ * v[1], s_ * v[0] + c * v[1]])
    out = []
    for C in (C_FRONT, C_BACK):
        cc = LAND + R((C - LAND) * sep); hv = R(AX * LOBE_OFF * ext)
        out.append(smin(circ(*(cc - hv), rr, gx, gy), circ(*(cc + hv), rr, gx, gy), K_PEANUT) * min(sx, sy))
    w = smooth(seg(u, 0.72, 1.0))                   # lock onto the exact logo outline
    dF = out[0] * (1 - w) + SD_FRONT * w
    dB = out[1] * (1 - w) + SD_BACK * w
    d = smin(dF, dB, kab)
    m = smooth(seg(t, 1.42, 1.86))
    return d, (dF, dB, m), 1.0

LDIR = np.array([-0.45, -0.75, 0.55]); LDIR /= np.linalg.norm(LDIR)
HV = LDIR + np.array([0, 0, 1.0]); HV /= np.linalg.norm(HV)

def shade(roi, d, blobs, appear, lens=0.0):
    alpha = np.clip(0.5 - d, 0, 1) * appear
    din = np.clip(-d, 0, None)
    m = blobs[2] if blobs else 0.0
    T = 46.0 * (1 - m) + 20.0 * m
    hgt = np.sqrt(np.clip(1 - (1 - np.minimum(din / T, 1)) ** 2, 0, 1))
    gy, gx = np.gradient(hgt)
    n = np.stack([-gx * T * 0.9, -gy * T * 0.9, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    spec = np.clip(n @ HV, 0, 1) ** 28
    edge = (1 - hgt)[..., None]
    caust = (np.clip(-(n[..., 0] * LDIR[0] + n[..., 1] * LDIR[1]) * 2.2, 0, 1) * hgt)[..., None]
    # water: what is behind it, slightly magnified tint, darker refracting rim
    behind = roi
    body = behind * 0.93 + TINT * 0.07 if MODE == 'light' else behind * 0.70 + TINT * 0.30
    rimk = edge ** 2.4 * (0.80 if MODE == 'light' else 0.55)
    # lens: the leaf above shows up inverted in the lower half of the drop
    down = np.clip(n[..., 1] * 1.6 + 0.15, 0, 1)[..., None] * hgt[..., None] ** 0.5
    LEAFC = hexc('#4E7F3A') if MODE == 'light' else hexc('#6F9A55')
    body = body * (1 - down * lens) + LEAFC * (down * lens)
    drop = body * (1 - rimk) + RIM * rimk
    drop = drop + (GLOW - drop) * np.clip(caust * 0.55, 0, 1)
    hl = np.clip((n[..., 0] * -0.55 + n[..., 1] * -0.78 - 0.42) / 0.08, 0, 1) * np.clip((hgt - 0.62) / 0.12, 0, 1)
    drop = drop + (1 - drop) * np.clip(spec * 0.55 + hl * 0.95, 0, 1)[..., None]
    if blobs:
        dF, dB, m = blobs
        isF = (dF <= dB)[..., None]
        flat = np.where(isF, FRONT, BACK)
        col = drop * (1 - m) + flat * m
    else:
        col = drop
    return col, alpha

def ripples(t):
    out = np.zeros(xx.shape, np.float32)
    rad = np.hypot(xx - LAND[0], yy - (LAND[1] + 26))
    for t0, amp in ((T_LAND, 0.20), (T_LAND + 0.11, 0.10)):
        p = seg(t, t0, t0 + 0.75)
        if 0 < p < 1:
            r = RD * 0.9 + 300 * out_cubic(p); width = 1.4 + 1.2 * p
            out += amp * (1 - p) ** 2 * np.clip(1 - np.abs(rad - r) / width, 0, 1)
    return out[..., None]

# ---------- logo leaf + type (Skia, vector) ----------
VEIN_LEN = skia.PathMeasure(P_VEIN, False).getLength()
def draw_logo_leaf(c, t):
    g = spring(seg(t, 1.50, 2.02), f=4.2, z=6.0)
    if g <= 0: return
    c.save()
    c.concat(LOGO_M)
    c.translate(44, 85); c.scale(g, g); c.rotate(-14 * (1 - g)); c.translate(-44, -85)
    st = skia.Paint(AntiAlias=True, Color4f=sk(LEAF_STROKE), Style=skia.Paint.kStroke_Style, StrokeWidth=3,
                    StrokeJoin=skia.Paint.kMiter_Join, StrokeMiter=4)
    c.drawPath(P_LEAF, st)
    c.drawPath(P_LEAF, skia.Paint(AntiAlias=True, Color4f=sk(LEAF)))
    v = smooth(seg(t, 1.72, 2.06))
    if v > 0:
        seg_p = skia.Path(); skia.PathMeasure(P_VEIN, False).getSegment(0, VEIN_LEN * v, seg_p, True)
        c.drawPath(seg_p, skia.Paint(AntiAlias=True, Color4f=sk(VEIN), Style=skia.Paint.kStroke_Style,
                                     StrokeWidth=1.8, StrokeCap=skia.Paint.kRound_Cap))
    c.restore()

def draw_text(c, t):
    a = out_cubic(seg(t, 1.78, 2.18)); rise = 22 * (1 - out_cubic(seg(t, 1.78, 2.24)))
    if a > 0:
        w = F_WORD.measureText('Neem')
        c.drawString('Neem', MCX - w / 2, WORD_BASE + rise, F_WORD, skia.Paint(AntiAlias=True, Color4f=sk(WORD, a)))
    a2 = out_cubic(seg(t, 1.90, 2.28)); rise2 = 14 * (1 - out_cubic(seg(t, 1.90, 2.32)))
    if a2 > 0:
        txt = 'AI SKINCARE SIMULATOR'
        adv = [F_TAG.measureText(ch) for ch in txt]
        tot = sum(adv) + TRACK * (len(adv) - 1)      # CSS tracking adds after each glyph; centre the ink
        x = MCX - tot / 2
        p = skia.Paint(AntiAlias=True, Color4f=sk(TAG, a2))
        for ch, aw in zip(txt, adv):
            c.drawString(ch, x, TAG_BASE + rise2, F_TAG, p); x += aw + TRACK

def draw_sprig(c, t):
    a = sprig_alpha(t)
    if a <= 0: return
    c.save(); c.concat(sprig_matrix(t))
    if LEAF_SHADOW > 0:
        sh = skia.Paint(AntiAlias=True, Alphaf=a * LEAF_SHADOW,
                        ImageFilter=skia.ImageFilters.DropShadowOnly(10, 26, 16, 16, skia.ColorBLACK))
        c.drawImage(SPRIG_IMG, 0, 0, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear), sh)
    c.drawImage(SPRIG_IMG, 0, 0, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear),
                skia.Paint(AntiAlias=True, Alphaf=a))
    c.restore()

DONE = 1.90   # liquid fully locked onto the logo outline
def frame(t):
    rgba = np.empty((H, W, 4), np.uint8)
    rgba[..., :3] = np.round(BG * 255).astype(np.uint8); rgba[..., 3] = 255
    surf = skia.Surface(rgba)
    with surf as c:
        draw_sprig(c, t)
        if t >= DONE:
            c.drawPath(P_BACK, skia.Paint(AntiAlias=True, Color4f=sk(BACK)))
            c.drawPath(P_FRONT, skia.Paint(AntiAlias=True, Color4f=sk(FRONT)))
    if t < DONE:
        img = rgba[..., :3].astype(np.float32) / 255
        roi = img[Y0:Y1, X0:X1]
        d, blobs, appear = scene(t)
        if SHADOW > 0 and appear > 0 and t > 0.8:
            off = 14
            ds = np.empty_like(d); ds[off:] = d[:-off]; ds[:off] = d[:1]
            land = smooth(seg(t, T_LAND - 0.08, T_LAND + 0.02))
            m = blobs[2] if blobs else 0.0
            sh = np.exp(-np.clip(ds, 0, None) / 16.0) * SHADOW * land * (1 - m)
            fall = seg(t, T_REL, T_LAND)
            rg = np.hypot((xx - LAND[0]) / 1.25, yy - (LAND[1] + 22)) / (RD * 0.9)
            sh = sh + np.exp(-rg ** 2) * 0.07 * fall ** 2 * (1 - land)
            roi *= (1 - sh[..., None])
        rp = ripples(t)
        roi[:] = roi * (1 - rp) + RIPPLE * rp
        lens = 0.42 * (1 - 0.6 * smooth(seg(t, T_REL, T_LAND))) * (1 - smooth(seg(t, T_LAND + 0.1, 1.5)))
        col, alpha = shade(roi.copy(), d, blobs, appear, lens)
        a = alpha[..., None]
        roi[:] = roi * (1 - a) + col * a
        rgba[..., :3] = np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8)
    with surf as c:
        draw_logo_leaf(c, t)
        draw_text(c, t)
    return rgba[..., :3].copy()

if __name__ == '__main__':
    if PREV:
        os.makedirs(PREV, exist_ok=True)
        for ts in [float(x) for x in sys.argv[4].split(',')]:
            Image.fromarray(frame(ts)).save(f'{PREV}/{MODE}_{ts:.2f}.png')
        sys.exit()
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
        '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '16', '-profile:v', 'high', '-level', '4.2',
        '-tune', 'film', '-g', str(NF), '-bf', '2',
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
        '-movflags', '+faststart', '-an', OUT], stdin=subprocess.PIPE)
    for i in range(NF):
        f = frame(i / FPS)
        ff.stdin.write(f.tobytes())
        if i == 0: Image.fromarray(f).save(OUT.replace('.mp4', '_first.png'))
        if i == NF - 1: Image.fromarray(f).save(OUT.replace('.mp4', '_last.png'))
    ff.stdin.close(); ff.wait()
