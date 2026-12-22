"""Neem marketplace mark, rebuilt from design/new Logo as clean geometry.

Layers, front to back: big leaf, lower right leaf, upper right leaf, pump bottle, dropper bottle, crescent.
Each layer is cut back from the ones in front of it by an even gap, so every separation is a real hole.
Canvas 256 x 256.
"""
import math
import sys

import pathops
from pathops import LineCap, LineJoin, Path, PathOp, op

K = 0.5522847498

# Tunables (variant overrides via argv: name=value).
P = dict(
    gap=3.6,       # separation between layers
    inner=2.4,     # separation between bottle parts
    rib=2.6,       # widest point of a leaf midrib
)
for arg in sys.argv[2:]:
    k, v = arg.split("=")
    P[k] = float(v)
OUT = sys.argv[1] if len(sys.argv) > 1 else "mark.svg"


def circle(cx, cy, r):
    p = Path()
    k = K * r
    p.moveTo(cx + r, cy)
    p.cubicTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r)
    p.cubicTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy)
    p.cubicTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r)
    p.cubicTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy)
    p.close()
    return p


def rrect(x0, y0, x1, y1, r, rb=None):
    """Rounded rect; rb = bottom radius (defaults to r)."""
    rb = r if rb is None else rb
    p = Path()
    k, kb = K * r, K * rb
    p.moveTo(x0 + r, y0)
    p.lineTo(x1 - r, y0)
    p.cubicTo(x1 - r + k, y0, x1, y0 + r - k, x1, y0 + r)
    p.lineTo(x1, y1 - rb)
    p.cubicTo(x1, y1 - rb + kb, x1 - rb + kb, y1, x1 - rb, y1)
    p.lineTo(x0 + rb, y1)
    p.cubicTo(x0 + rb - kb, y1, x0, y1 - rb + kb, x0, y1 - rb)
    p.lineTo(x0, y0 + r)
    p.cubicTo(x0, y0 + r - k, x0 + r - k, y0, x0 + r, y0)
    p.close()
    return p


def shape(start, *segs):
    """segs: ('L', x, y) or ('C', x1, y1, x2, y2, x, y)."""
    p = Path()
    p.moveTo(*start)
    for s in segs:
        if s[0] == "L":
            p.lineTo(*s[1:])
        else:
            p.cubicTo(*s[1:])
    p.close()
    return p


def U(*paths):
    out = paths[0]
    for q in paths[1:]:
        out = op(out, q, PathOp.UNION)
    return out


def D(a, b):
    return op(a, b, PathOp.DIFFERENCE)


def I(a, b):
    return op(a, b, PathOp.INTERSECTION)


def grow(p, d):
    """p dilated by d (round joins)."""
    s = Path(p)
    s.stroke(d * 2, LineCap.ROUND_CAP, LineJoin.ROUND_JOIN, 4)
    s.convertConicsToQuads()
    return U(p, s)


def lens(a, b, bend, width):
    """A tapered midrib from a to b: two arcs that bow by `bend` (+ = to the left of a→b) and part by `width`."""
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L
    def ctrl(t, off):
        return (ax + dx * t + nx * off, ay + dy * t + ny * off)
    c1a, c2a = ctrl(0.33, bend + width * 0.75), ctrl(0.66, bend + width * 0.75)
    c1b, c2b = ctrl(0.33, bend - width * 0.75), ctrl(0.66, bend - width * 0.75)
    return shape(a, ("C", *c1a, *c2a, *b), ("C", *c2b, *c1b, *a))


G, g, RIB = P["gap"], P["inner"], P["rib"]

# ---- The bowl the leaves fill, and the crescent ----
BOWL = circle(128, 124, 116)
crescent = D(circle(128, 108, 90), circle(128 + 13.3 * math.cos(math.radians(10)), 108 + 13.3 * math.sin(math.radians(10)), 83.3))

# ---- Big leaf (front) ----
L0 = (12.6, 112)
M = (120, 146)
B = (128 + 116 * math.cos(math.radians(62.3)), 124 + 116 * math.sin(math.radians(62.3)))
big_edge = shape(L0, ("C", 30, 134, 80, 138, *M), ("C", 160, 154, 186, 190, *B), ("L", 128, 300), ("L", -20, 300), ("L", -20, 112))
big = I(BOWL, big_edge)
big = D(big, lens((46, 151), (B[0] - 2, B[1] - 3), 2.5, RIB))

# ---- Lower right leaf ----
T2 = (128 + 116 * math.cos(math.radians(12)), 124 + 116 * math.sin(math.radians(12)))
N = (176, 190)
lower = I(BOWL, shape(T2, ("C", 215, 156, 188, 168, *N), ("L", 160, 270), ("L", 270, 270), ("L", 270, 140)))
lower = D(lower, grow(big, G))

# ---- Upper right leaf ----
T3 = (240, 88)
upper = shape((173, 196), ("C", 166, 150, 204, 110, *T3), ("C", 252, 122, 244, 165, 214, 188), ("L", 186, 200))
upper = D(upper, lens((179, 186), (236, 101), 3.0, RIB))
upper = D(upper, grow(U(big, lower), G))

# ---- Pump bottle ----
pc = 176  # axis
PUMP_END = P.get("pump_end", 182)
pump_body = rrect(pc - 29, 92.5, pc + 29, PUMP_END, 8)
pump_collar = rrect(pc - 16, 73, pc + 16, 92.5 - g, 2.5)
stem = rrect(pc - 9, 54, pc + 9, 73 - g, 0)
nozzle = shape((154, 51.5), ("C", 166, 46.5, 196, 45.5, 213, 50.5), ("L", 208.5, 61.5),
               ("C", 198, 57, 170, 56.5, 155, 57.5),
               ("C", 151.5, 57.7, 150.5, 52.2, 154, 51.5))
pump = U(pump_body, pump_collar, U(stem, nozzle))

# ---- Dropper bottle ----
dc = 117
drop_body = rrect(dc - 26, 117, dc + 26, 175, 7)
drop_collar = rrect(dc - 16, 96, dc + 16, 117 - g, 2.5)
bulb = rrect(dc - 9, 71, dc + 9, 96 - g, 9, 0)
dropper = U(drop_body, drop_collar, bulb)

front = U(big, lower, upper)
pump = D(pump, grow(front, G))
dropper = D(dropper, grow(U(front, pump), G))
crescent = D(crescent, grow(U(front, pump, dropper), G))

mark = U(front, pump, dropper, crescent)
mark.simplify()
# Optical centre: a hair above the geometric centre.
_b = mark.bounds
mark = mark.transform(translateX=128 - (_b[0] + _b[2]) / 2, translateY=127.2 - (_b[1] + _b[3]) / 2)
_t = dict(translateX=128 - (_b[0] + _b[2]) / 2, translateY=127.2 - (_b[1] + _b[3]) / 2)
LAYERS = {name: p.transform(**_t) for name, p in dict(leafShadow=grow(front, G), leaves=front, big=big, lower=lower, upper=upper, pump=pump, dropper=dropper, crescent=crescent).items()}


def svg_d(p):
    out = []
    for verb, pts in p.segments:
        f = lambda xy: f"{xy[0]:.2f} {xy[1]:.2f}"
        if verb == "moveTo":
            out.append("M" + f(pts[0]))
        elif verb == "lineTo":
            out.append("L" + f(pts[0]))
        elif verb == "curveTo":
            out.append("C" + " ".join(f(q) for q in pts))
        elif verb == "qCurveTo":
            # TrueType-style runs: implied on-curve points halfway between consecutive controls.
            ctrl, end = pts[:-1], pts[-1]
            for j, c in enumerate(ctrl):
                nxt = end if j == len(ctrl) - 1 else ((c[0] + ctrl[j + 1][0]) / 2, (c[1] + ctrl[j + 1][1]) / 2)
                out.append("Q" + f(c) + " " + f(nxt))
        elif verb == "closePath":
            out.append("Z")
    return "".join(out)


x0, y0, x1, y1 = mark.bounds
print(f"translate {_t}", file=sys.stderr)
print(f"bounds x {x0:.1f}-{x1:.1f}  y {y0:.1f}-{y1:.1f}  centre ({(x0+x1)/2:.1f}, {(y0+y1)/2:.1f})", file=sys.stderr)
with open(OUT, "w") as fh:
    fh.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>Neem</title><path fill="#000" fill-rule="nonzero" d="{svg_d(mark)}"/></svg>\n')

import json
with open(OUT.replace(".svg", ".layers.json"), "w") as fh:
    json.dump({k: svg_d(v) for k, v in LAYERS.items()} | {"mark": svg_d(mark)}, fh)
