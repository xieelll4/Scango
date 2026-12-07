"""Draw the app logo from simple shapes and write every icon, splash and favicon.

Usage (from the project root):  python scripts/generate-icons.py

The logo is a rounded tile in the app's brand green (the same colour as the Home
scan tile), with near-black scan-corner brackets around a two-tone capsule. Everything is drawn here, so there is no source artwork.
"""
import os
import sys
from PIL import Image, ImageDraw

root = os.path.join(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'), '')

GRAD_TOP = (77, 228, 140)      # #4DE48C, a touch lighter than the tile
GRAD_BOTTOM = (52, 207, 116)   # #34CF74, colors.tiles.green
WHITE = (255, 255, 255, 255)
INK = (13, 15, 18, 255)        # #0D0F12, colors.ink
INK_SOFT = (13, 15, 18, 110)
PAGE_BG = (255, 255, 255, 255)  # app background (light)
SS = 4                          # supersampling for smooth edges


def gradient(n):
    """Diagonal gradient, top-left to bottom-right."""
    g = Image.new('RGBA', (n, n))
    px = g.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * (n - 1))
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(GRAD_TOP, GRAD_BOTTOM)) + (255,)
    return g


def rounded_mask(n, radius):
    m = Image.new('L', (n, n), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, n - 1, n - 1], radius=radius, fill=255)
    return m


def draw_brackets(draw, n, colour):
    """Four scan-corner brackets: thick L shapes with round caps and a rounded bend."""
    inset = n * 0.20
    arm = n * 0.17
    w = round(n * 0.062)
    half = w / 2
    for cx, cy, dx, dy in (
        (inset, inset, 1, 1),
        (n - inset, inset, -1, 1),
        (inset, n - inset, 1, -1),
        (n - inset, n - inset, -1, -1),
    ):
        points = [(cx + dx * arm, cy), (cx, cy), (cx, cy + dy * arm)]
        draw.line(points, fill=colour, width=w, joint='curve')
        for ex, ey in (points[0], points[2]):
            draw.ellipse([ex - half, ey - half, ex + half, ey + half], fill=colour)


def capsule(n, solid=WHITE, soft=(255, 255, 255, 150), outline_only=False):
    """A capsule rotated 45 degrees: one solid half, one translucent half."""
    length, height = round(n * 0.46), round(n * 0.19)
    layer = Image.new('RGBA', (length, height), (0, 0, 0, 0))
    mask = Image.new('L', (length, height), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, length - 1, height - 1], radius=height // 2, fill=255)
    if outline_only:
        inner = round(height * 0.17)
        md.rounded_rectangle([inner, inner, length - 1 - inner, height - 1 - inner],
                             radius=height // 2 - inner, fill=0)
        # divider
        md.rectangle([length // 2 - inner // 2, 0, length // 2 + inner // 2, height], fill=255)
        fill = Image.new('RGBA', (length, height), solid)
        layer = Image.composite(fill, layer, mask)
    else:
        left = Image.new('RGBA', (length, height), solid)
        right = Image.new('RGBA', (length, height), soft)
        split = Image.new('L', (length, height), 0)
        ImageDraw.Draw(split).rectangle([0, 0, length // 2 - 1, height], fill=255)
        halves = Image.composite(left, right, split)
        layer = Image.composite(halves, layer, mask)
        # thin gap between the halves
        gap = max(2, round(height * 0.07))
        ImageDraw.Draw(layer).rectangle(
            [length // 2 - gap // 2, 0, length // 2 + gap // 2, height], fill=(0, 0, 0, 0))
        clean = Image.new('L', (length, height), 0)
        ImageDraw.Draw(clean).rectangle([length // 2 - gap // 2, 0, length // 2 + gap // 2, height], fill=255)
        layer.putalpha(Image.composite(Image.new('L', (length, height), 0), layer.getchannel('A'), clean))
    return layer.rotate(45, resample=Image.BICUBIC, expand=True)


def logo_tile(size, rounded=True):
    """The full-colour logo on its tile; rounded leaves the corners transparent."""
    n = size * SS
    tile = gradient(n // 8).resize((n, n), Image.BICUBIC)
    d = ImageDraw.Draw(tile)
    draw_brackets(d, n, INK)
    pill = capsule(n, solid=INK, soft=INK_SOFT)
    tile.alpha_composite(pill, ((n - pill.width) // 2, (n - pill.height) // 2))
    if rounded:
        tile.putalpha(rounded_mask(n, round(n * 0.23)))
    return tile.resize((size, size), Image.LANCZOS)


def glyph(size):
    """White brackets + capsule outline on transparent: for Android themed icons."""
    n = size * SS
    g = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    draw_brackets(ImageDraw.Draw(g), n, WHITE)
    pill = capsule(n, outline_only=True)
    g.alpha_composite(pill, ((n - pill.width) // 2, (n - pill.height) // 2))
    return g.resize((size, size), Image.LANCZOS)


def save(img, rel, **kw):
    img.save(root + rel, optimize=True, **kw)
    print('wrote', rel, img.size)


# In-app logo and native splash
save(logo_tile(512), 'assets/splash-logo.png')

# iOS / Expo icon: full-bleed tile (iOS applies its own corner mask)
save(logo_tile(1024, rounded=False).convert('RGB'), 'assets/app-icon.png')

# Android adaptive icon: green background layer + ink glyph foreground
bg = gradient(54).resize((432, 432), Image.BICUBIC)
save(bg, 'assets/adaptive-icon-background.png')
fg = Image.new('RGBA', (432, 432), (0, 0, 0, 0))
mark = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
mark_d = ImageDraw.Draw(mark)
draw_brackets(mark_d, 1024, INK)
p = capsule(1024, solid=INK, soft=INK_SOFT)
mark.alpha_composite(p, ((1024 - p.width) // 2, (1024 - p.height) // 2))
mark = mark.resize((288, 288), Image.LANCZOS)          # the visible safe circle
fg.alpha_composite(mark, (72, 72))
save(fg, 'assets/adaptive-icon-foreground.png')
mono = Image.new('RGBA', (432, 432), (0, 0, 0, 0))
mono.alpha_composite(glyph(288), (72, 72))
save(mono, 'assets/adaptive-icon-monochrome.png')

# Favicons
for rel in ('assets/favicon.png', 'public/favicon.png'):
    save(logo_tile(48), rel)
logo_tile(256).save(root + 'public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('wrote public/favicon.ico')

# PWA icons (maskable: keep the logo inside the inner 80% circle)
for size in (192, 512):
    canvas = Image.new('RGBA', (size, size), PAGE_BG)
    s = round(size * 0.62)
    canvas.alpha_composite(logo_tile(s), ((size - s) // 2, (size - s) // 2))
    save(canvas.convert('RGB'), f'public/icon-{size}.png')
