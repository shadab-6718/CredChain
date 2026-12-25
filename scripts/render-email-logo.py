"""Render the CredChain SVG symbol for email clients. Requires Pillow."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
svg = ET.parse(root / "frontend/public/logo.svg").getroot()
ns = {"s": "http://www.w3.org/2000/svg"}
scale = 4
size = (512 * scale, 512 * scale)
image = Image.new("RGBA", size)

def point(x, y):
    return (round(x * scale), round(y * scale))

for path in svg.findall("s:path", ns):
    tokens = iter(re.findall(r"[MLCZ]|-?\d+(?:\.\d+)?", path.attrib["d"]))
    points = []
    for cmd in tokens:
        if cmd in ("M", "L"):
            x, y = float(next(tokens)), float(next(tokens))
            points.append(point(x, y))
        elif cmd == "C":
            x1, y1, x2, y2, x3, y3 = [float(next(tokens)) for _ in range(6)]
            for i in range(1, 25):
                t = i / 24
                u = 1 - t
                points.append(point(u**3*x + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3,
                                    u**3*y + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*y3))
            x, y = x3, y3
    mask = Image.new("L", size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    if path.attrib.get("fill", "").startswith("url"):
        gradient = Image.new("RGB", (512, 512))
        gradient.putdata([(0, int(229 - 152 * (x + y) / 1022), int(255 - 191 * (x + y) / 1022))
                          for y in range(512) for x in range(512)])
        image.paste(gradient.resize(size), mask=mask)
    else:
        image.paste(path.attrib["fill"], mask=mask)

draw = ImageDraw.Draw(image)
for circle in svg.findall("s:circle", ns):
    x, y, r = (float(circle.attrib[k]) for k in ("cx", "cy", "r"))
    draw.ellipse([point(x-r, y-r), point(x+r, y+r)], fill=circle.attrib["fill"])
draw.polygon([point(256, 222), point(290, 256), point(256, 290), point(222, 256)], fill="white")
draw.ellipse([point(248, 248), point(264, 264)], fill="#006064")
image.resize((128, 128), Image.Resampling.LANCZOS).save(root / "frontend/public/credchain-email-logo.png")
