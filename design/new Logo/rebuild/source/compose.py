"""Compose the Neem marks, colour versions and lockups from the built layers. Letters are outlines."""
import json
import sys

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = "/Users/houcine/Documents/neem-ai-app/node_modules/@expo-google-fonts/"
PLAYFAIR = ROOT + "playfair-display/600SemiBold/PlayfairDisplay_600SemiBold.ttf"
INTER = ROOT + "inter/500Medium/Inter_500Medium.ttf"
OUT = sys.argv[1] if len(sys.argv) > 1 else "out"

FOREST = "#0B3A24"     # heading forest: the one-colour mark
BRAND = "#1F6B40"
DEEP = "#032A17"
CREAM = "#F7F2E8"
SAGE_HI = "#B9DB9C"
SAGE = "#6FAE6E"
SAGE_LO = "#2E7A45"

L = json.load(open("mark-v3.layers.json"))
S = json.load(open("mark-small-v1.layers.json"))


def text(font_path, s, size, tracking=0.0):
    """Outline `s` at cap-ish `size` (font units scaled so unitsPerEm = size). Returns (d, advance width, capHeight px)."""
    font = TTFont(font_path)
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font["head"].unitsPerEm
    scale = size / upm
    pen = SVGPathPen(gs)
    x = 0.0
    for i, ch in enumerate(s):
        name = cmap[ord(ch)]
        g = gs[name]
        g.draw(TransformPen(pen, (scale, 0, 0, -scale, x, 0)))
        x += g.width * scale + (tracking * size if i < len(s) - 1 else 0)
    cap = font["OS/2"].sCapHeight * scale
    return pen.getCommands(), x, cap


def svg(w, h, body, title="Neem"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}"><title>{title}</title>{body}</svg>\n'


def write(name, content):
    with open(f"{OUT}/{name}", "w") as fh:
        fh.write(content)


GRADS = f"""<defs>
<linearGradient id="leaf" x1="0.15" y1="0.1" x2="0.8" y2="1"><stop offset="0" stop-color="{SAGE_HI}"/><stop offset="0.55" stop-color="{SAGE}"/><stop offset="1" stop-color="{SAGE_LO}"/></linearGradient>
<linearGradient id="moon" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="{SAGE_HI}"/><stop offset="1" stop-color="{SAGE}"/></linearGradient>
<linearGradient id="tile" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="{BRAND}"/><stop offset="1" stop-color="{FOREST}"/></linearGradient>
</defs>"""


def colour_layers(lay, bottles=CREAM):
    """The mark in colour, for dark grounds: sage leaves and crescent, cream bottles."""
    leaves = "".join(f'<path fill="url(#leaf)" d="{lay[k]}"/>' for k in ("big", "lower", "upper"))
    return (f'<path fill="url(#moon)" d="{lay["crescent"]}"/>'
            f'<path fill="{bottles}" d="{lay["dropper"]}"/><path fill="{bottles}" d="{lay["pump"]}"/>{leaves}')


def mono(lay, colour):
    return f'<path fill="{colour}" d="{lay["mark"]}"/>'


# ---- Symbols ----
write("neem-mark.svg", svg(256, 256, mono(L, FOREST)))
write("neem-mark-black.svg", svg(256, 256, mono(L, "#000")))
write("neem-mark-small.svg", svg(256, 256, mono(S, FOREST)))
write("neem-mark-colour.svg", svg(256, 256, GRADS + colour_layers(L)))

# App icon: the mark on the forest tile, sized to ~74% of the tile (Apple's safe area).
def icon(lay, size=1024, scale=0.74):
    s = size * scale / 256
    off = (size - 256 * s) / 2
    return svg(size, size, GRADS + f'<rect width="{size}" height="{size}" fill="url(#tile)"/>'
               f'<g transform="translate({off:.2f} {off:.2f}) scale({s:.4f})">{colour_layers(lay)}</g>')

write("neem-app-icon.svg", icon(L))
write("neem-app-icon-small.svg", icon(S))

# ---- Lockups (height 256 = the symbol) ----
word_d, word_w, word_cap = text(PLAYFAIR, "NEEM", 150, tracking=0.08)
tag_d, tag_w, tag_cap = text(INTER, "SKINCARE MARKETPLACE", 30, tracking=0.22)


def horizontal(colour, word_colour=None, body_mark=None):
    word_colour = word_colour or colour
    gap = 44
    x = 256 + gap
    base = 128 + word_cap / 2  # optical: caps centred on the symbol
    w = x + word_w + 6
    mark_body = body_mark if body_mark is not None else mono(L, colour)
    return svg(w, 256, f'{mark_body}<path fill="{word_colour}" transform="translate({x:.2f} {base:.2f})" d="{word_d}"/>')


def stacked(colour, word_colour=None, body_mark=None):
    word_colour = word_colour or colour
    word_scale = 1.0
    W = max(word_w, tag_w, 256) + 40
    mark_x = (W - 256) / 2
    word_base = 256 + 48 + word_cap
    tag_base = word_base + 34 + tag_cap
    H = tag_base + 8
    mark_body = body_mark if body_mark is not None else mono(L, colour)
    return svg(W, H,
               f'<g transform="translate({mark_x:.2f} 0)">{mark_body}</g>'
               f'<path fill="{word_colour}" transform="translate({(W - word_w * word_scale) / 2:.2f} {word_base:.2f})" d="{word_d}"/>'
               f'<path fill="{word_colour}" transform="translate({(W - tag_w) / 2:.2f} {tag_base:.2f})" d="{tag_d}"/>')


write("neem-lockup-horizontal.svg", horizontal(FOREST))
write("neem-lockup-stacked.svg", stacked(FOREST))
write("neem-lockup-horizontal-white.svg", horizontal("#FFFFFF"))
write("neem-lockup-stacked-colour-dark.svg", stacked(CREAM, body_mark=GRADS + colour_layers(L)))
print("ok")

# ---- Neem Plus: the crescent turns to gold and a gold plus sign rises beside its tip ----
PLAYFAIR_IT = ROOT + "playfair-display/500Medium_Italic/PlayfairDisplay_500Medium_Italic.ttf"
HONEY_HI, HONEY, HONEY_LO, HONEY_TEXT = "#E2C27A", "#C8A45A", "#A07E36", "#8E6E26"
GOLD_HI, GOLD_LO = "#F3E2B0", "#CFAE62"  # on dark grounds


def plus_sign(cx, cy, arm, t):
    r = t / 2
    return (f'M{cx - r:.2f} {cy - arm + r:.2f}a{r:.2f} {r:.2f} 0 0 1 {t:.2f} 0V{cy - r:.2f}H{cx + arm - r:.2f}'
            f'a{r:.2f} {r:.2f} 0 0 1 0 {t:.2f}H{cx + r:.2f}V{cy + arm - r:.2f}a{r:.2f} {r:.2f} 0 0 1 {-t:.2f} 0'
            f'V{cy + r:.2f}H{cx - arm + r:.2f}a{r:.2f} {r:.2f} 0 0 1 0 {-t:.2f}H{cx - r:.2f}Z')


PLUS_D = plus_sign(229, 26, 10, 6.2)
PLUS_D_SMALL = plus_sign(229, 26, 12, 9)
PLUS_GRADS = f"""<defs>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{HONEY_HI}"/><stop offset="0.5" stop-color="{HONEY}"/><stop offset="1" stop-color="{HONEY_LO}"/></linearGradient>
<linearGradient id="goldDark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{GOLD_HI}"/><stop offset="1" stop-color="{GOLD_LO}"/></linearGradient>
<linearGradient id="leaf" x1="0.15" y1="0.1" x2="0.8" y2="1"><stop offset="0" stop-color="{SAGE_HI}"/><stop offset="0.55" stop-color="{SAGE}"/><stop offset="1" stop-color="{SAGE_LO}"/></linearGradient>
<linearGradient id="tile" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="{BRAND}"/><stop offset="1" stop-color="{FOREST}"/></linearGradient>
</defs>"""


def plus_light(lay, plus_d=PLUS_D):
    body = "".join(f'<path fill="{FOREST}" d="{lay[k]}"/>' for k in ("dropper", "pump", "leaves"))
    return f'<path fill="url(#gold)" d="{lay["crescent"]}"/>{body}<path fill="url(#gold)" d="{plus_d}"/>'


def plus_dark(lay, plus_d=PLUS_D):
    leaves = "".join(f'<path fill="url(#leaf)" d="{lay[k]}"/>' for k in ("big", "lower", "upper"))
    return (f'<path fill="url(#goldDark)" d="{lay["crescent"]}"/><path fill="{CREAM}" d="{lay["dropper"]}"/>'
            f'<path fill="{CREAM}" d="{lay["pump"]}"/>{leaves}<path fill="url(#goldDark)" d="{plus_d}"/>')


write("neem-plus-mark.svg", svg(256, 256, PLUS_GRADS + plus_light(L), "Neem Plus"))
write("neem-plus-mark-small.svg", svg(256, 256, PLUS_GRADS + plus_light(S, PLUS_D_SMALL), "Neem Plus"))
write("neem-plus-mark-dark.svg", svg(256, 256, PLUS_GRADS + plus_dark(L), "Neem Plus"))
write("neem-plus-app-icon.svg", svg(1024, 1024, PLUS_GRADS + '<rect width="1024" height="1024" fill="url(#tile)"/>'
      f'<g transform="translate(133.12 133.12) scale(2.96)">{plus_dark(L)}</g>', "Neem Plus"))

plus_word_d, plus_word_w, _ = text(PLAYFAIR_IT, "Plus", 150)


def plus_horizontal(dark=False):
    word = CREAM if dark else FOREST
    gold = "url(#goldDark)" if dark else HONEY_TEXT
    gap = 44
    x = 256 + gap
    base = 128 + word_cap / 2
    x2 = x + word_w + 36
    w = x2 + plus_word_w + 8
    mark = plus_dark(L) if dark else plus_light(L)
    return svg(w, 256, PLUS_GRADS + mark
               + f'<path fill="{word}" transform="translate({x:.2f} {base:.2f})" d="{word_d}"/>'
               + f'<path fill="{gold}" transform="translate({x2:.2f} {base:.2f})" d="{plus_word_d}"/>', "Neem Plus")


write("neem-plus-lockup-horizontal.svg", plus_horizontal())
write("neem-plus-lockup-horizontal-dark.svg", plus_horizontal(True))
print("plus ok")
