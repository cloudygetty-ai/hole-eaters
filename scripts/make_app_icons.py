# Generates the app icons (Home Screen, install, favicon) from the logo art.
# Run from the repo root: python3 scripts/make_app_icons.py   (needs Pillow)
# After changing the art, bump ?v= on the icon URLs in *.html and the manifest, or phones keep the old icon.
from PIL import Image, ImageChops, ImageFilter

art = Image.open('scripts/assets/icon-source.jpg').convert('RGB')
# Inside the gold frame: phones round or mask the corners, which would slice through it.
logo = art.crop((35, 35, 1381, 1381))
# Ring and tongue only: the lettering is unreadable at favicon size.
emblem = art.crop((375, 30, 1040, 695))

def save(im, size, *paths):
    for p in paths:
        im.resize((size, size), Image.LANCZOS).save(p)

def padded(scale):
    # Shrinks the art and blends its background out to the edges. Bright pixels (gold, drips) are kept
    # whole so the blend never eats a spike tip.
    W = logo.width
    n, m = round(W * scale), 70
    off = (W - n) // 2
    small = logo.resize((n, n), Image.LANCZOS)
    corner = small.crop((2, 2, 42, 42)).resize((1, 1), Image.BOX).getpixel((0, 0))
    fade = Image.new('L', (n, n), 0)
    fade.paste(255, (m, m, n - m, n - m))
    fade = fade.filter(ImageFilter.GaussianBlur(m / 2.5))
    bright = small.convert('L').point(lambda v: min(255, max(0, (v - 25) * 8)))
    bg = Image.new('RGB', (W, W), corner)
    bg.paste(small, (off, off), ImageChops.lighter(fade, bright))
    return bg

tile = padded(0.93)
save(tile, 180, 'public/icons/apple-touch-icon.png', 'public/apple-touch-icon.png', 'public/apple-touch-icon-precomposed.png')
save(tile, 192, 'public/icons/icon-192.png')
save(tile, 512, 'public/icons/icon-512.png')
# Android may crop to a circle 80% wide
save(padded(0.74), 512, 'public/icons/maskable-512.png')
save(emblem, 48, 'public/favicon.png')
# Browsers ask for /favicon.ico on their own, so it has to exist too
emblem.resize((48, 48), Image.LANCZOS).save('public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
