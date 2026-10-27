/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  editedFaceInputTransform,
  editedFaceOf,
  FACE_VIEW,
  faceInputTransform,
  faceInventoryKey,
  isPlaced,
  parseFaceCrop,
  placeTransform,
} from "./face-crop.ts";

const crop = {
  x: 228,
  y: 332,
  width: 638,
  height: 870,
  fill: "neem/face-crops/women-v1-01/fill-v1.png",
  frame: "neem/face-crops/women-v1-01/frame-v1.png",
};
const framing = { width: 1094, height: 1438, background: "#EAE3D6", faceTop: 0.025, faceChin: 0.775, faceCrop: crop };

describe("parseFaceCrop", () => {
  it("reads the crop stored in a face model's framing", () => {
    assert.deepEqual(parseFaceCrop(framing), crop);
  });

  it("is null for a face without one, or one that doesn't fit the photo", () => {
    assert.equal(parseFaceCrop({ ...framing, faceCrop: undefined }), null);
    assert.equal(parseFaceCrop(null), null);
    assert.equal(parseFaceCrop({ ...framing, faceCrop: { ...crop, x: 500 } }), null);
    assert.equal(parseFaceCrop({ ...framing, faceCrop: { ...crop, frame: "" } }), null);
    assert.equal(parseFaceCrop({ ...framing, faceCrop: { ...crop, width: 638.5 } }), null);
  });
});

describe("face crop transformations", () => {
  it("cuts the box and lays the fill over it, untrimmed and lossless for an edit", () => {
    assert.equal(
      faceInputTransform(crop),
      "cm-extract,x-228,y-332,w-638,h-870:l-image,i-neem@@face-crops@@women-v1-01@@fill-v1.png,t-false,l-end:f-png,lo-true",
    );
    assert.ok(faceInputTransform(crop, FACE_VIEW).endsWith(":f-jpg,q-90"));
  });

  it("cuts the next edit's input from the stored edited face, with the fill stretched over it", () => {
    assert.equal(editedFaceInputTransform(crop), "l-image,i-neem@@face-crops@@women-v1-01@@fill-v1.png,w-bw,h-bh,c-force,t-false,l-end:f-png,lo-true");
    assert.equal(editedFaceOf("neem/users/u1/faces/f1-1-placed.jpg"), "neem/users/u1/faces/f1-1-face.png");
    assert.equal(editedFaceOf("neem/users/u1/faces/f1-1-placed.png"), "neem/users/u1/faces/f1-1-face.png");
  });

  it("puts the edited face back at the box's size and place, under the frame, as a JPEG", () => {
    assert.equal(
      placeTransform(crop, "neem/users/u1/faces/f1-1-face.png"),
      "l-image,i-neem@@users@@u1@@faces@@f1-1-face.png,w-638,h-870,c-force,t-false,lx-228,ly-332,l-end" +
        ":l-image,i-neem@@face-crops@@women-v1-01@@frame-v1.png,t-false,lx-228,ly-332,l-end:f-jpg,q-95",
    );
  });

  it("knows a placed image by its name (JPEG, or PNG before)", () => {
    assert.ok(isPlaced("neem/users/u1/faces/f1-1-placed.jpg"));
    assert.ok(isPlaced("neem/users/u1/faces/f1-1-placed.png"));
    assert.ok(!isPlaced("neem/users/u1/faces/f1-1.png"));
    assert.ok(!isPlaced("neem/users/u1/faces/f1-1-face.png"));
  });

  it("caches a reading of the face alone apart from one of the whole photo", () => {
    assert.equal(faceInventoryKey("neem/face-models/a.png"), "neem/face-models/a.png#face");
  });
});
