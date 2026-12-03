"""Draw the home-screen icons. Commit the PNGs; this regenerates them."""

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"
BG = (17, 20, 15, 255)
TRACK = (47, 58, 32, 255)
RING = (223, 242, 90, 255)


def render(size: int, maskable: bool) -> Image.Image:
    scale = 4
    canvas = size * scale
    image = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, canvas, canvas), fill=BG)
    inset = int(canvas * (0.27 if maskable else 0.18))
    stroke = int(canvas * (0.075 if maskable else 0.085))
    box = (inset, inset, canvas - 1 - inset, canvas - 1 - inset)
    draw.arc(box, 0, 360, fill=TRACK, width=stroke)
    draw.arc(box, start=-90, end=210, fill=RING, width=stroke)
    center = (canvas - 1) / 2
    radius = (box[2] - box[0]) / 2
    cap = stroke / 2
    for degrees in (-90, 210):
        angle = math.radians(degrees)
        x = center + radius * math.cos(angle)
        y = center + radius * math.sin(angle)
        draw.ellipse((x - cap, y - cap, x + cap, y + cap), fill=RING)
    return image.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    for size, maskable, name in (
        (192, False, "icon-192.png"),
        (512, False, "icon-512.png"),
        (192, True, "icon-maskable-192.png"),
        (512, True, "icon-maskable-512.png"),
    ):
        render(size, maskable).save(ROOT / name)


if __name__ == "__main__":
    main()
