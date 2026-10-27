"""Face-only edit assets for one face model portrait (see src/lib/server/face-crop.ts).

usage: python build_crop.py <portrait.png> <background #RRGGBB> <out_dir>
  portrait: the face model's original file (?tr=orig-true); background: its framing background.
Then upload out_dir/fill.png and frame.png to neem/face-crops/<slug>/fill-v1.png and frame-v1.png
(npm run imagekit:upload) and add crop.json's box to `faceCrops` in scripts/seed-face-models.mts.

Setup (once; the models are git-ignored):
  python3 -m venv scripts/face-crop/.venv
  scripts/face-crop/.venv/bin/pip install mediapipe opencv-python-headless
  mkdir -p scripts/face-crop/models && cd scripts/face-crop/models
  curl -LO https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
  curl -LO https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite

1. The bare face: jawline to hairline, cheek to cheek (no hair, no ears), from MediaPipe face
   landmarks (outline, pushed out a little below the nose to reach the real jaw edge) and the
   multiclass selfie segmenter (hair/hijab above the nose sets the hairline; beards stay in).
2. Grown past it (~70 px into the hair, ~40 px past the cheeks, ~25 px under the jaw), so the
   seam falls in hair and shadow, and boxed at 22:30 (the edit size's aspect).
3. fill.png: background color over everything but the grown cut (what the model sees).
   frame.png: the photo's pixels around the face, transparent over it, soft edge 14 px inside.
   crop.json: the box. review.png: outlines on the photo + the model's input.
"""
import json
import os
import sys

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

HERE = os.path.dirname(os.path.abspath(__file__))
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
             152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
BACKGROUND, HAIR, CLOTHES, OTHERS = 0, 1, 4, 5
HAIRLINE_INSET = 8
JAW_GROW = 1.045
SIDE, TOP, BOTTOM = 40, 70, 26
PASTE_INSET, PASTE_SIGMA = 14, 6.0

src, bg_hex, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out_dir, exist_ok=True)
bgr = cv2.imread(src)
h, w = bgr.shape[:2]
image = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
el = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))

landmarker = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
    base_options=mpt.BaseOptions(model_asset_path=f"{HERE}/models/face_landmarker.task"), num_faces=1))
found = landmarker.detect(image).face_landmarks
if not found:
    sys.exit(f"no face found in {src}")
pts = np.array([[p.x * w, p.y * h] for p in found[0]])
oval = pts[FACE_OVAL]
center = oval.mean(axis=0)
nose_y, chin_y = pts[1][1], oval[:, 1].max()
ramp = np.clip((oval[:, 1] - nose_y) / (chin_y - nose_y), 0, 1)
oval = center + (oval - center) * (1 + (JAW_GROW - 1) * ramp)[:, None]

segmenter = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
    base_options=mpt.BaseOptions(model_asset_path=f"{HERE}/models/selfie_multiclass_256x256.tflite"),
    output_category_mask=True, output_confidence_masks=True))
conf = [cv2.resize(m.numpy_view(), (w, h), interpolation=cv2.INTER_LINEAR) for m in segmenter.segment(image).confidence_masks]
classes = np.argmax(np.stack(conf), axis=0)

# 1. The bare face.
brow_y = pts[[105, 334, 66, 296]][:, 1].min()
upper = oval[oval[:, 1] < brow_y]
lx, rx = upper[:, 0].min(), upper[:, 0].max()
region = np.zeros((h, w), np.uint8)
cv2.fillPoly(region, [np.array([[lx, brow_y], [lx, 0], [rx, 0], [rx, brow_y]], np.int32)], 255)
cv2.fillPoly(region, [oval.astype(np.int32)], 255)
covering = np.isin(classes, [HAIR, OTHERS]).astype(np.uint8) * 255
covering[int(nose_y):] = 0  # beards and moustaches are part of the face
covering = cv2.dilate(covering, el(2))
skin = ~np.isin(classes, [BACKGROUND, CLOTHES]) & (covering == 0)
mask = ((region > 0) & skin).astype(np.uint8) * 255
_, labels = cv2.connectedComponents(mask)
nose = pts[1].astype(int)
mask = (labels == labels[nose[1], nose[0]]).astype(np.uint8) * 255
contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
mask = np.zeros_like(mask)
cv2.drawContours(mask, [max(contours, key=cv2.contourArea)], -1, 255, cv2.FILLED)
k = el(4)
mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_OPEN, k), cv2.MORPH_CLOSE, k)
cols = np.where(mask[: int(brow_y)].any(axis=0))[0]
if len(cols):
    top = np.array([np.argmax(mask[:, x] > 0) for x in cols], float)
    def rolling(a, win, fn):
        p = np.pad(a, win // 2, mode="edge")
        return np.array([fn(p[i:i + win]) for i in range(len(a))])
    smooth = rolling(rolling(rolling(top, 121, np.max), 121, np.min), 41, np.mean)
    for x, y in zip(cols, smooth + HAIRLINE_INSET):
        mask[: int(round(y)), x] = 0
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k)
face = (cv2.GaussianBlur(cv2.erode(mask, el(2)), (0, 0), 1.5) > 127).astype(np.uint8) * 255

# 2. Grown past the face.
def shift_up(m, d):
    o = np.zeros_like(m); o[:-d] = m[d:]; return o
rows = np.where(face.any(1))[0]
grown = cv2.dilate(face, el(SIDE))
grown = cv2.bitwise_or(grown, cv2.dilate(shift_up(face, TOP), el(SIDE - 10)))
upper_rows = np.zeros_like(face); upper_rows[: rows.max() - 120] = 255
grown = cv2.bitwise_and(grown, cv2.bitwise_or(cv2.dilate(face, el(BOTTOM)), upper_rows))
grown = (cv2.GaussianBlur(grown, (0, 0), 3) > 127).astype(np.uint8) * 255
ys, xs = np.where(grown > 0)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
pad = 10
kk = int(np.ceil(max((x1 - x0 + 2 * pad) / 22, (y1 - y0 + 2 * pad) / 30)))
BW, BH = 22 * kk, 30 * kk
if BW > w or BH > h:
    sys.exit(f"box {BW}x{BH} doesn't fit {w}x{h}")
X = int(np.clip(round((x0 + x1) / 2 - BW / 2), 0, w - BW))
Y = int(np.clip(round((y0 + y1) / 2 - BH / 2), 0, h - BH))
box = grown[Y:Y + BH, X:X + BW]
clipped = int(box.sum() // 255) != int(grown.sum() // 255)

# 3. Assets.
bg = tuple(int(bg_hex[i:i + 2], 16) for i in (5, 3, 1))  # BGR
visible = cv2.GaussianBlur(box, (0, 0), 0.8)
cv2.imwrite(f"{out_dir}/fill.png", np.dstack([np.full((BH, BW, 3), bg, np.uint8), 255 - visible]))
paste = cv2.GaussianBlur(cv2.erode(box, el(PASTE_INSET)), (0, 0), PASTE_SIGMA)
cv2.imwrite(f"{out_dir}/frame.png", np.dstack([bgr[Y:Y + BH, X:X + BW], 255 - paste]))
f = (255 - visible)[..., None] / 255.
model_input = (bgr[Y:Y + BH, X:X + BW] * (1 - f) + np.array(bg) * f).astype(np.uint8)
cv2.imwrite(f"{out_dir}/input.png", model_input)
json.dump({"x": X, "y": Y, "width": BW, "height": BH}, open(f"{out_dir}/crop.json", "w"))

o = bgr.copy()
for m, col in [(face, (255, 0, 255)), (None, (0, 200, 0))]:
    full = m if m is not None else np.zeros((h, w), np.uint8)
    if m is None:
        full[Y:Y + BH, X:X + BW] = (paste > 127) * 255
    c, _ = cv2.findContours(full, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(o, c, -1, col, 3)
cv2.rectangle(o, (X, Y), (X + BW, Y + BH), (255, 0, 0), 3)
rh = 600
review = np.hstack([cv2.resize(o, (int(w * rh / h), rh)), cv2.resize(model_input, (int(BW * rh / BH), rh))])
cv2.imwrite(f"{out_dir}/review.png", review)
print(json.dumps({"box": [X, Y, BW, BH], "clipped": clipped}))
