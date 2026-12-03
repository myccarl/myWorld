"""Bake mobile AO/GI atlases. RGB is sRGB irradiance; alpha is linear occlusion.
Run from the repository with Python, Pillow and NumPy after updating lightmaps.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / "game" / "assets"
SOURCE = ASSETS / "lightmaps"
TARGET = ASSETS / "mobile-light"
SIZES = {"street": 1024, "dock": 1024, "hut": 1280, "storm": 512, "nature": 512}


def original(stem):
    for ext in ("webp", "png"):
        path = SOURCE / f"{stem}.{ext}"
        if path.exists():
            with Image.open(path) as image:
                return image.convert("RGB")
    raise FileNotFoundError(stem)


def irradiance(stem, size):
    image = original(stem)
    if image.size == (size, size):
        return image
    srgb = np.asarray(image, dtype=np.float32) / 255
    linear = np.where(srgb <= .04045, srgb / 12.92, ((srgb + .055) / 1.055) ** 2.4)
    channels = [np.asarray(Image.fromarray(c).resize((size, size), Image.Resampling.BOX))
                for c in linear.transpose(2, 0, 1)]
    linear = np.stack(channels, axis=2).clip(0, 1)
    srgb = np.where(linear <= .0031308, 12.92 * linear, 1.055 * linear ** (1/2.4) - .055)
    return Image.fromarray(np.rint(srgb * 255).astype(np.uint8))


def atlases():
    for area, size in SIZES.items():
        image = irradiance(f"{area}_gi", size)
        ao = original(f"{area}_ao").getchannel("R").resize(image.size, Image.Resampling.BOX)
        image.putalpha(ao)
        yield area, image
    yield "hut_night", irradiance("hut_night", 1024)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare shipped pixels to the source maps")
    args = parser.parse_args()
    if not args.check:
        TARGET.mkdir(exist_ok=True)
    for name, image in atlases():
        output = TARGET / f"{name}.webp"
        if args.check:
            with Image.open(output) as shipped:
                if not np.array_equal(np.asarray(shipped), np.asarray(image)):
                    raise SystemExit(f"Stale mobile lightmap: {output}")
            print(f"{name}: source match at {image.width} x {image.height}")
        else:
            image.save(output, lossless=True, exact=True, method=5)
