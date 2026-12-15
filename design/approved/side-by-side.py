#!/usr/bin/env python3
"""Put an approved design PNG and a build PNG side by side.

Usage: python3 side-by-side.py approved.png build.png out.png

- The build is scaled to the approved image's width (aspect ratio kept).
- Both halves are padded at the bottom to the same height (padding colour = the
  approved image's bottom-left pixel, so it blends with the frame background).
- "Approved" and "Build" captions sit above each half; a thin gutter separates them.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

GUTTER = 12          # px between the two halves
CAPTION_H = 64       # px band above the images for the captions
CAPTION_SIZE = 32    # caption font size
BG = (255, 255, 255)
GUTTER_COLOR = (255, 0, 255)
CAPTION_COLOR = (17, 17, 17)

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]


def load_font(size):
    for p in FONT_CANDIDATES:
        try:
            f = ImageFont.truetype(p, size)
            try:
                f.set_variation_by_axes([32, 700])  # Inter variable: opsz, wght
            except Exception:
                pass
            return f
        except Exception:
            continue
    return ImageFont.load_default()


def side_by_side(approved_path, build_path, out_path):
    approved = Image.open(approved_path).convert("RGB")
    build = Image.open(build_path).convert("RGB")
    w = approved.width
    bh = max(1, round(build.height * w / build.width))
    build = build.resize((w, bh), Image.LANCZOS)
    h = max(approved.height, build.height)
    pad = approved.getpixel((0, approved.height - 1))

    total_w = w * 2 + GUTTER
    out = Image.new("RGB", (total_w, CAPTION_H + h), BG)
    left = Image.new("RGB", (w, h), pad); left.paste(approved, (0, 0))
    right = Image.new("RGB", (w, h), pad); right.paste(build, (0, 0))
    out.paste(left, (0, CAPTION_H))
    out.paste(right, (w + GUTTER, CAPTION_H))
    d = ImageDraw.Draw(out)
    d.rectangle([w, 0, w + GUTTER - 1, out.height - 1], fill=GUTTER_COLOR)
    font = load_font(CAPTION_SIZE)
    for text, x0 in (("Approved", 0), ("Build", w + GUTTER)):
        box = d.textbbox((0, 0), text, font=font)
        tw, th = box[2] - box[0], box[3] - box[1]
        d.text((x0 + (w - tw) / 2 - box[0], (CAPTION_H - th) / 2 - box[1]), text, font=font, fill=CAPTION_COLOR)
    out.save(out_path)
    return out.size


if __name__ == "__main__":
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    size = side_by_side(sys.argv[1], sys.argv[2], sys.argv[3])
    print(f"wrote {sys.argv[3]} {size[0]}x{size[1]}")
