"""Bake the remaining masonry and oak response for build_greylock.py's atlas."""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image


root = Path(__file__).resolve().parents[3]
assets = root / "game" / "assets"
glb = (assets / "town.glb").read_bytes()
n = struct.unpack_from("<I", glb, 12)[0]
doc = json.loads(glb[20:20 + n])
material = next(m for m in doc["materials"] if m["name"] == "Greylock yard atlas")
texture = doc["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
image = doc["images"][texture["extensions"]["EXT_texture_webp"]["source"]]
view = doc["bufferViews"][image["bufferView"]]
start = 28 + n + view.get("byteOffset", 0)
albedo = np.asarray(Image.open(io.BytesIO(glb[start:start + view["byteLength"]])).convert("RGB"), dtype=float)
assert albedo.shape == (1024, 1024, 3)

# Red is height, green is roughness. Unrelated lettering, glazing, iron and
# printed paper keep their authored uniform roughness and a flat height.
out = np.zeros_like(albedo, dtype=np.uint8)
out[:, :, 0] = 128
out[:, :, 1] = 255


def courses(left, top, width, height, brick_w, brick_h, use=None):
    y, x = np.indices((height, width))
    u = (x - (y // brick_h % 2) * (brick_w // 2)) % brick_w
    v = y % brick_h
    edge = np.minimum(np.minimum(u, brick_w-u), np.minimum(v, brick_h-v))
    face = np.clip(edge / 2.1, 0., 1.)
    tone = albedo[top:top+height, left:left+width].mean(axis=2)
    p = out[top:top+height, left:left+width]
    if use is None:
        use = np.ones_like(face, dtype=bool)
    grit = np.clip((tone - 91.) * .30, -12, 12)
    p[:, :, 0][use] = np.rint(128 + face * (48 + .25 * grit))[use]
    p[:, :, 1][use] = np.rint(249 - face * (30 + grit))[use]


mask = np.ones((384, 512), dtype=bool)
for top, bottom in [(21, 156), (210, 354)]:
    for i in range(4):
        x = i*128 + 17
        mask[top-16:bottom+11, x-7:x+96] = False
mask[177:188] = False
courses(0, 0, 512, 384, 39, 13, mask)
courses(768, 0, 256, 128, 33, 12)
courses(0, 384, 512, 128, 52, 16)

# Match the fibres in the existing oak tile, rather than imposing a second
# differently oriented grain. Gentle contrast limits the relief on small props.
grain = np.clip((albedo[131:184, 515:1023, 0] - 124.) * .85, -18, 18)
out[131:184, 515:1023, 0] = np.rint(142 + grain)
out[131:184, 515:1023, 1] = np.rint(211 - .7 * grain)
Image.fromarray(out).save(assets / "shore" / "greylock_relief.webp", lossless=True, method=6)
