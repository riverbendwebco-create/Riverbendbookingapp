"""Makes every icon size from logo-original.png. Run: python3 brand/make-icons.py (needs pillow and numpy)."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
MOBILE, WEB = HERE / "../apps/mobile/assets", HERE / "../apps/web"
BG, WHITE, BLUE = (np.array(c, float) for c in [(2, 20, 42), (237, 244, 251), (99, 192, 250)])

# Lift the mark off its background. Each pixel is a mix of navy and one of the two mark colors.
px = np.asarray(Image.open(HERE / "logo-original.png").convert("RGB"), float)
def mix(fg):
    d = fg - BG
    a = np.clip(((px - BG) @ d) / (d @ d), 0, 1)
    return a, np.linalg.norm(px - (BG + a[..., None] * d), axis=-1)
(aw, ew), (ab, eb) = mix(WHITE), mix(BLUE)
check = eb < ew
alpha = np.where(check, ab, aw)
alpha = np.clip((alpha - 0.06) / 0.88, 0, 1)  # drops faint noise in the flat areas
alpha[:8] = alpha[-8:] = 0
alpha[:, :8] = alpha[:, -8:] = 0
# The app is black and white, so the letter is white or black and the check mark is gray. The original keeps its blue.
def drawn(letter, tick):
    rgb = np.where(check[..., None], np.array([tick] * 3, float), np.array([letter] * 3, float))
    return Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype("uint8"), "RGBA")
mark, dark = drawn(255, 150), drawn(10, 130)
ys, xs = np.nonzero(alpha > 0.5)
box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
center = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])
radius = np.hypot(xs - center[0], ys - center[1]).max()
back = (0, 0, 0)

def centered(size, reach, source=mark):
    """The mark in the middle of a clear square, fitting inside a circle `reach` pixels in radius."""
    s = reach / radius
    im = source.resize((round(source.width * s), round(source.height * s)), Image.LANCZOS)
    out = Image.new("RGBA", (size, size))
    out.paste(im, (round(size / 2 - center[0] * s), round(size / 2 - center[1] * s)))
    return out

def tile(size, rounded):
    im = Image.new("RGBA", mark.size, back + (255,))
    im.alpha_composite(mark)
    if rounded:
        mask = Image.new("L", im.size)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), im.width * 0.22, fill=255)
        im.putalpha(mask)
    return im.resize((size, size), Image.LANCZOS)

tile(1024, False).convert("RGB").save(MOBILE / "icon.png")
centered(1024, 1024 * 33 / 108).save(MOBILE / "adaptive-icon.png")  # Android's safe zone is 66 of 108
shape = Image.new("RGBA", mark.size, (255, 255, 255, 0))
shape.putalpha(mark.getchannel("A"))
centered(96, 46, shape).save(MOBILE / "notification-icon.png")
tile(192, True).save(WEB / "app/icon.png")
tile(180, False).convert("RGB").save(WEB / "app/apple-icon.png")
for name, source in (("white", mark), ("black", dark)):
    small = source.crop(box).resize((round(128 * (box[2] - box[0]) / (box[3] - box[1])), 128), Image.LANCZOS)
    small.save(WEB / f"public/logo-{name}.png")
    small.save(MOBILE / f"logo-{name}.png")
