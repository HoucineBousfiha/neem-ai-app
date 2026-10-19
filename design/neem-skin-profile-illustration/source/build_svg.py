"""Generate the animated, transparent 'Your skin profile' illustration as a single SVG.

All text is converted to vector outlines (Inter), so it renders identically everywhere,
including when the SVG is used as a plain <img>. Animation is CSS inside the SVG.
"""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONT_DIR = "/usr/share/fonts/opentype/inter/"
FONTS = {w: TTFont(FONT_DIR + f"Inter-{w}.otf") for w in ("Regular", "Medium", "SemiBold")}


def kern_pairs(font):
    """Very small GPOS pair-kerning reader (format 1 + 2) for nicer spacing."""
    pairs, cls = {}, []
    if "GPOS" not in font:
        return pairs, cls
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for st in lookup.SubTable:
            if lookup.LookupType == 9:
                st = st.ExtSubTable
            if getattr(st, "LookupType", lookup.LookupType) != 2 and lookup.LookupType not in (2, 9):
                continue
            if not hasattr(st, "Format"):
                continue
            if st.Format == 1:
                cov = st.Coverage.glyphs
                for i, ps in enumerate(st.PairSet):
                    for pv in ps.PairValueRecord:
                        v = getattr(pv.Value1, "XAdvance", 0) if pv.Value1 else 0
                        if v:
                            pairs[(cov[i], pv.SecondGlyph)] = v
            elif st.Format == 2:
                cls.append(st)
    return pairs, cls


KERN = {w: kern_pairs(f) for w, f in FONTS.items()}


def kern(weight, a, b):
    pairs, cls = KERN[weight]
    if (a, b) in pairs:
        return pairs[(a, b)]
    for st in cls:
        if a not in st.Coverage.glyphs:
            continue
        c1 = st.ClassDef1.classDefs.get(a, 0)
        c2 = st.ClassDef2.classDefs.get(b, 0)
        rec = st.Class1Record[c1].Class2Record[c2]
        v = getattr(rec.Value1, "XAdvance", 0) if rec.Value1 else 0
        if v:
            return v
    return 0


def text_path(s, size, weight="Regular", x=0.0, y=0.0):
    """Return (svg path d, total width, list of x offsets after each char)."""
    font = FONTS[weight]
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    hmtx = font["hmtx"]
    sc = size / upm
    pen = SVGPathPen(gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.') or '0')
    cx = 0.0
    offsets = []
    prev = None
    for ch in s:
        g = cmap.get(ord(ch)) or cmap.get(ord("?"))
        if prev is not None:
            cx += kern(weight, prev, g)
        tp = TransformPen(pen, (sc, 0, 0, -sc, x + cx * sc, y))
        gs[g].draw(tp)
        cx += hmtx[g][0]
        offsets.append(x + cx * sc)
        prev = g
    return pen.getCommands(), cx * sc, offsets


def width(s, size, weight="Regular"):
    return text_path(s, size, weight)[1]


# ------------------------------------------------------------------ layout
W = 482
INK, MUTED, PLACE = "#1d3a24", "#59606f", "#9ca4b6"
GREEN, LEAF = "#2f5d3a", "#4f8a5b"
MOD_BG, MOD_INK, MILD_BG, MILD_INK = "#fcefc6", "#8a3b12", "#d8e6d4", "#2f5d3a"

PLACEHOLDER = "e.g. Acne on my forehead, oily skin…"
TYPED = "Acne on my forehead, oily skin"
ANALYSING = "Building your skin profile"
CHIPS = [("Acne", "Moderate", "mod"), ("Blackheads", "Mild", "mild"),
         ("Excess oil", "Moderate", "mod"), ("Dark spots", "Mild", "mild")]
REGION_BOLD = "Forehead · T-zone"
REGION_REST = " — areas are mapped from your description, so the simulation shows change where it matters."

IN_H, IN_R, IN_FS, IN_PAD = 50, 15, 13.5, 17
CHIP_H, CHIP_FS, BADGE_FS, BADGE_H = 37, 12.8, 10.6, 19
CHIP_GAP_X, CHIP_GAP_Y = 11, 10
CHIPS_Y = 70
CARD_FS, CARD_LH, CARD_PAD = 12.3, 20, 17

LOOP = 10.0  # seconds

parts = []      # svg body fragments
css = []        # extra css rules


def pct(sec):
    return f"{sec / LOOP * 100:.2f}%"


# ---------- input
in_text_y = IN_H / 2 + IN_FS * 0.36
ph_d, _, _ = text_path(PLACEHOLDER, IN_FS, "Regular", IN_PAD, in_text_y)
ty_d, ty_w, ty_off = text_path(TYPED, IN_FS, "Regular", IN_PAD, in_text_y)

T_TYPE0 = 0.6
CHAR = 0.05
T_TYPE1 = T_TYPE0 + len(TYPED) * CHAR
T_AN0 = T_TYPE1 + 0.3
T_AN1 = T_AN0 + 1.15
T_CHIP0 = T_AN1 + 0.05
CHIP_STEP = 0.2
T_CARD = T_CHIP0 + len(CHIPS) * CHIP_STEP + 0.35
T_OUT0 = 8.6
T_OUT1 = 9.2

# typing: clip width steps exactly at glyph boundaries; caret follows
steps_clip, steps_caret = [], []
steps_clip.append(f"0%, {pct(T_TYPE0)} {{ transform: scaleX(0); }}")
for i, xo in enumerate(ty_off):
    t = T_TYPE0 + (i + 1) * CHAR
    sx = (xo - IN_PAD + 0.5) / (ty_w + 1)
    steps_clip.append(f"{pct(t)} {{ transform: scaleX({sx:.4f}); }}")
    steps_caret.append(f"{pct(t)} {{ transform: translateX({xo - IN_PAD:.2f}px); }}")
steps_clip.append(f"{pct(T_OUT0)} {{ transform: scaleX(1); opacity: 1; }}")
steps_clip.append(f"{pct(T_OUT1)}, 100% {{ transform: scaleX(1); opacity: 0; }}")
css.append("@keyframes type { " + " ".join(steps_clip) + " }")
css.append("#typed-clip { animation: type var(--loop) steps(1, end) infinite; transform-box: view-box; transform-origin: %.2fpx 0; }" % IN_PAD)
css.append("#typed { animation: fadeText var(--loop) linear infinite; }")
css.append(f"@keyframes fadeText {{ 0%, {pct(T_OUT0)} {{ opacity: 1; }} {pct(T_OUT1)}, 100% {{ opacity: 0; }} }}")
css.append("@keyframes caretMove { 0%, " + pct(T_TYPE0) + " { transform: translateX(0); } " + " ".join(steps_caret) + f" 100% {{ transform: translateX({ty_w:.2f}px); }} }}")
css.append(f"#caret {{ animation: caretMove var(--loop) steps(1, end) infinite, caretShow var(--loop) linear infinite; transform-box: view-box; }}")
css.append(f"@keyframes caretShow {{ 0%, {pct(T_TYPE0 - 0.05)} {{ opacity: 0; }} {pct(T_TYPE0)}, {pct(T_AN0)} {{ opacity: 1; }} {pct(T_AN0 + 0.05)}, 100% {{ opacity: 0; }} }}")
css.append("#caret rect { animation: blink 1s steps(1, end) infinite; }")
css.append("@keyframes blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }")
css.append(f"#placeholder {{ animation: ph var(--loop) linear infinite; }}")
css.append(f"@keyframes ph {{ 0%, {pct(T_TYPE0 - 0.15)} {{ opacity: 1; }} {pct(T_TYPE0 - 0.05)}, {pct(T_OUT1 + 0.1)} {{ opacity: 0; }} {pct(T_OUT1 + 0.4)}, 100% {{ opacity: 1; }} }}")

# focus + analysing glow
css.append(f"#in-border {{ animation: inBorder var(--loop) ease-in-out infinite; }}")
css.append(f"@keyframes inBorder {{ 0%, {pct(T_TYPE0 - 0.2)} {{ stroke: #ebe6da; }} {pct(T_TYPE0)}, {pct(T_AN1)} {{ stroke: #b4ceae; }} {pct(T_AN1 + 0.4)}, 100% {{ stroke: #ebe6da; }} }}")
glow_steps = [f"0%, {pct(T_TYPE0 - 0.2)} {{ opacity: 0; stroke-width: 6; }}", f"{pct(T_TYPE0)}, {pct(T_AN0)} {{ opacity: .55; stroke-width: 7; }}"]
t = T_AN0
k = 0
while t < T_AN1 - 0.05:
    glow_steps.append(f"{pct(t + 0.28)} {{ opacity: 1; stroke-width: 12; }}")
    glow_steps.append(f"{pct(min(t + 0.56, T_AN1))} {{ opacity: .6; stroke-width: 7; }}")
    t += 0.56
glow_steps.append(f"{pct(T_AN1 + 0.35)}, 100% {{ opacity: 0; stroke-width: 6; }}")
css.append("#in-glow { animation: inGlow var(--loop) ease-in-out infinite; }")
css.append("@keyframes inGlow { " + " ".join(glow_steps) + " }")

# sparkle button
SPX, SPY = W - 26, IN_H / 2
css.append("#spark-bg { animation: sparkBg var(--loop) ease-in-out infinite; transform-box: fill-box; transform-origin: center; }")
css.append(f"@keyframes sparkBg {{ 0%, {pct(T_AN0 - 0.1)} {{ opacity: 0; transform: scale(.6); }} {pct(T_AN0 + 0.15)}, {pct(T_AN1)} {{ opacity: 1; transform: scale(1); }} {pct(T_AN1 + 0.3)}, 100% {{ opacity: 0; transform: scale(.7); }} }}")
css.append("#spark-icon { animation: sparkIcon var(--loop) ease-in-out infinite; transform-box: fill-box; transform-origin: center; }")
spin = [f"0%, {pct(T_AN0)} {{ fill: {LEAF}; opacity: .45; transform: rotate(0) scale(1); }}"]
t = T_AN0 + 0.15
n = 0
while t < T_AN1:
    n += 1
    spin.append(f"{pct(t)} {{ fill: #ffffff; opacity: 1; transform: rotate({n * 45}deg) scale({1.15 if n % 2 else 1}); }}")
    t += 0.28
spin.append(f"{pct(T_AN1 + 0.3)}, {pct(T_OUT0)} {{ fill: {LEAF}; opacity: 1; transform: rotate({n * 45}deg) scale(1); }}")
spin.append(f"{pct(T_OUT1)}, 100% {{ fill: {LEAF}; opacity: .45; transform: rotate({n * 45}deg) scale(1); }}")
css.append("@keyframes sparkIcon { " + " ".join(spin) + " }")

parts.append(f'''
  <g id="input">
    <rect id="in-glow" x="0.5" y="0.5" width="{W - 1}" height="{IN_H - 1}" rx="{IN_R}" fill="none" stroke="{LEAF}" stroke-opacity=".14"/>
    <rect x="0.5" y="0.5" width="{W - 1}" height="{IN_H - 1}" rx="{IN_R}" fill="#fffdf9" fill-opacity=".9"/>
    <rect id="in-border" x="0.5" y="0.5" width="{W - 1}" height="{IN_H - 1}" rx="{IN_R}" fill="none" stroke="#ebe6da" stroke-width="1"/>
    <path id="placeholder" d="{ph_d}" fill="{PLACE}"/>
    <clipPath id="typed-cp"><rect id="typed-clip" x="{IN_PAD - 0.5}" y="8" width="{ty_w + 1:.2f}" height="{IN_H - 16}"/></clipPath>
    <path id="typed" d="{ty_d}" fill="{INK}" clip-path="url(#typed-cp)"/>
    <g id="caret"><rect x="{IN_PAD + 0.6:.2f}" y="{IN_H / 2 - 8.5:.2f}" width="1.6" height="17" rx=".8" fill="{LEAF}"/></g>
    <circle id="spark-bg" cx="{SPX}" cy="{SPY}" r="13" fill="{GREEN}"/>
    <g transform="translate({SPX - 8} {SPY - 8}) scale(.6667)"><path id="spark-icon" fill="{LEAF}" d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9z M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/></g>
  </g>''')

# ---------- analysing shimmer (overlays chip area)
an_d, an_w, _ = text_path(ANALYSING, 11.5, "Medium", 0, CHIPS_Y + 31)
css.append("#analysing { animation: an var(--loop) ease-in-out infinite; }")
css.append(f"@keyframes an {{ 0%, {pct(T_AN0 - 0.05)} {{ opacity: 0; }} {pct(T_AN0 + 0.2)}, {pct(T_AN1 - 0.15)} {{ opacity: 1; }} {pct(T_AN1 + 0.1)}, 100% {{ opacity: 0; }} }}")
css.append("#shine { animation: shine 1.1s linear infinite; transform-box: view-box; }")
css.append(f"@keyframes shine {{ from {{ transform: translateX(-180px); }} to {{ transform: translateX({W + 20}px); }} }}")
parts.append(f'''
  <g id="analysing">
    <clipPath id="bar-cp"><rect x="0" y="{CHIPS_Y + 6}" width="{W}" height="4" rx="2"/></clipPath>
    <g clip-path="url(#bar-cp)">
      <rect x="0" y="{CHIPS_Y + 6}" width="{W}" height="4" fill="#e3ede0"/>
      <rect id="shine" x="0" y="{CHIPS_Y + 6}" width="160" height="4" fill="url(#shine-g)"/>
    </g>
    <path d="{an_d}" fill="{LEAF}"/>
  </g>''')

# ---------- chips
x, y = 0.0, CHIPS_Y
chip_parts = []
for i, (label, level, kind) in enumerate(CHIPS):
    lw = width(label, CHIP_FS, "Regular")
    bw = width(level, BADGE_FS, "SemiBold") + 18
    cw = 15 + lw + 10 + bw + 7.5
    if x > 0 and x + cw > W:
        x, y = 0.0, y + CHIP_H + CHIP_GAP_Y
    ld, _, _ = text_path(label, CHIP_FS, "Regular", x + 15, y + CHIP_H / 2 + CHIP_FS * 0.36)
    bx = x + 15 + lw + 10
    by = y + (CHIP_H - BADGE_H) / 2
    bd, _, _ = text_path(level, BADGE_FS, "SemiBold", bx + 9, by + BADGE_H / 2 + BADGE_FS * 0.36)
    bg, ink = (MOD_BG, MOD_INK) if kind == "mod" else (MILD_BG, MILD_INK)
    t_in = T_CHIP0 + i * CHIP_STEP
    css.append(f"#chip{i} {{ animation: chip{i} var(--loop) infinite; transform-box: fill-box; transform-origin: center; }}")
    css.append(f"@keyframes chip{i} {{ 0%, {pct(t_in)} {{ opacity: 0; transform: translateY(9px) scale(.9); animation-timing-function: cubic-bezier(.34,1.56,.64,1); }} "
               f"{pct(t_in + 0.45)} {{ opacity: 1; transform: none; }} {pct(T_OUT0 + i * 0.05)} {{ opacity: 1; transform: none; animation-timing-function: ease-in; }} "
               f"{pct(T_OUT1 + i * 0.05)}, 100% {{ opacity: 0; transform: translateY(-4px) scale(.97); }} }}")
    css.append(f"#badge{i} {{ animation: badge{i} var(--loop) infinite; transform-box: fill-box; transform-origin: center; }}")
    css.append(f"@keyframes badge{i} {{ 0%, {pct(t_in + 0.18)} {{ opacity: 0; transform: scale(.75); animation-timing-function: cubic-bezier(.34,1.56,.64,1); }} {pct(t_in + 0.55)}, 100% {{ opacity: 1; transform: none; }} }}")
    chip_parts.append(f'''
    <g id="chip{i}">
      <rect x="{x + .5:.2f}" y="{y + .5:.2f}" width="{cw - 1:.2f}" height="{CHIP_H - 1}" rx="{(CHIP_H - 1) / 2}" fill="#fffcf3" stroke="#f1ebdd"/>
      <path d="{ld}" fill="{INK}"/>
      <g id="badge{i}">
        <rect x="{bx:.2f}" y="{by:.2f}" width="{bw:.2f}" height="{BADGE_H}" rx="{BADGE_H / 2}" fill="{bg}"/>
        <path d="{bd}" fill="{ink}"/>
      </g>
    </g>''')
    x += cw + CHIP_GAP_X
chips_bottom = y + CHIP_H
parts.append("\n  <g id=\"chips\">" + "".join(chip_parts) + "\n  </g>")

# ---------- region card
CARD_Y = chips_bottom + 33
words = [(w, "bold") for w in REGION_BOLD.split(" ")] + [(w, "reg") for w in REGION_REST.strip().split(" ")]
# first rest word follows the bold run with a space; build lines greedily
max_w = W - 2 * CARD_PAD
lines, cur, cur_w = [], [], 0.0
space = width(" ", CARD_FS)
for wtxt, kind in words:
    ww = width(wtxt, CARD_FS, "SemiBold" if kind == "bold" else "Regular")
    add = ww + (space if cur else 0)
    if cur and cur_w + add > max_w:
        lines.append(cur); cur, cur_w = [], 0.0; add = ww
    cur.append((wtxt, kind)); cur_w += add
lines.append(cur)
card_h = CARD_PAD * 2 + CARD_LH * (len(lines) - 1) + CARD_FS
card_paths = []
bold_end = None
for li, line in enumerate(lines):
    ly = CARD_Y + CARD_PAD + CARD_FS * 0.78 + li * CARD_LH
    lx = CARD_PAD
    for wi, (wtxt, kind) in enumerate(line):
        if wi:
            lx += space
        d, ww, _ = text_path(wtxt, CARD_FS, "SemiBold" if kind == "bold" else "Regular", lx, ly)
        card_paths.append(f'<path d="{d}" fill="{INK if kind == "bold" else MUTED}"/>')
        if kind == "bold":
            bold_end = (lx + ww, ly)
        lx += ww
ul_y = bold_end[1] + 3.5
ul_w = bold_end[0] - CARD_PAD
css.append("#card { animation: card var(--loop) infinite; transform-box: fill-box; transform-origin: center; }")
css.append(f"@keyframes card {{ 0%, {pct(T_CARD)} {{ opacity: 0; transform: translateY(12px); animation-timing-function: cubic-bezier(.22,1,.36,1); }} "
           f"{pct(T_CARD + 0.6)}, {pct(T_OUT0 + 0.1)} {{ opacity: 1; transform: none; animation-timing-function: ease-in; }} {pct(T_OUT1 + 0.1)}, 100% {{ opacity: 0; transform: translateY(-4px); }} }}")
css.append("#underline { animation: ul var(--loop) infinite; transform-box: fill-box; transform-origin: left center; }")
css.append(f"@keyframes ul {{ 0%, {pct(T_CARD + 0.45)} {{ transform: scaleX(0); animation-timing-function: cubic-bezier(.22,1,.36,1); }} {pct(T_CARD + 1.2)}, 100% {{ transform: scaleX(1); }} }}")
css.append("#zone-pulse { animation: zp var(--loop) infinite; }")
css.append(f"@keyframes zp {{ 0%, {pct(T_CARD + 0.6)} {{ opacity: 0; }} {pct(T_CARD + 1.2)} {{ opacity: .5; }} {pct(T_CARD + 2.0)} {{ opacity: .15; }} {pct(T_CARD + 2.8)} {{ opacity: .45; }} {pct(T_OUT0)}, 100% {{ opacity: 0; }} }}")
parts.append(f'''
  <g id="card">
    <rect x=".5" y="{CARD_Y + .5:.2f}" width="{W - 1}" height="{card_h - 1:.2f}" rx="15" fill="#fffdf9" fill-opacity=".75" stroke="#ebe6da"/>
    <rect id="zone-pulse" x=".5" y="{CARD_Y + .5:.2f}" width="{W - 1}" height="{card_h - 1:.2f}" rx="15" fill="none" stroke="{LEAF}" stroke-opacity=".35" stroke-width="1.2"/>
    <rect id="underline" x="{CARD_PAD}" y="{ul_y:.2f}" width="{ul_w:.2f}" height="2" rx="1" fill="{LEAF}" opacity=".55"/>
    {"".join(card_paths)}
  </g>''')

H = CARD_Y + card_h + 1
M = 8  # transparent margin so the focus glow is never clipped

reduced = """
  @media (prefers-reduced-motion: reduce) {
    * { animation: none !important; }
    #placeholder, #caret, #analysing, #spark-bg, #in-glow, #zone-pulse { opacity: 0; }
    #spark-icon { fill: #4f8a5b; }
  }"""

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="-{M} -{M} {W + 2 * M} {H + 2 * M:.0f}" width="{W + 2 * M}" height="{H + 2 * M:.0f}" role="img" aria-label="Typing a skin description, which AI turns into skin concerns and mapped face zones">
<style>
  :root {{ --loop: {LOOP}s; }}
  {chr(10).join("  " + c for c in css)}
  {reduced}
</style>
<defs>
  <linearGradient id="shine-g" x1="0" x2="1">
    <stop offset="0" stop-color="{LEAF}" stop-opacity="0"/>
    <stop offset=".5" stop-color="{LEAF}"/>
    <stop offset="1" stop-color="{LEAF}" stop-opacity="0"/>
  </linearGradient>
</defs>
{"".join(parts)}
</svg>
'''
open("neem-skin-profile.svg", "w").write(svg)
print("size", W, round(H), "bytes", len(svg), "lines", len(lines), "T_CARD", round(T_CARD, 2))
