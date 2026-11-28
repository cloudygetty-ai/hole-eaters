# Generates the monochrome notification badge and the Home Screen shortcut icons in public/icons.
# Run: python3 scripts/make_pwa_icons.py public/icons   (needs Pillow and the Noto Color Emoji font)
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

out = sys.argv[1]
S = 4  # supersample

def badge():
    # Android draws the status-bar badge from alpha only: white ring (the logo's "O") with a tongue.
    W = 96 * S
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy, ro, ri = 48 * S, 38 * S, 31 * S, 19 * S
    d.ellipse([cx - ro, cy - ro, cx + ro, cy + ro], fill='white')
    d.ellipse([cx - ri, cy - ri, cx + ri, cy + ri], fill=(0, 0, 0, 0))
    # tongue: rounded lobe hanging from the ring's bottom
    tw, top, bot = 19 * S, 50 * S, 86 * S
    d.rounded_rectangle([cx - tw, top, cx + tw, bot], radius=tw, fill='white')
    im.resize((96, 96), Image.LANCZOS).save(f'{out}/badge-96.png', optimize=True)

def shortcut(name, emoji, ring):
    # Full-bleed dark tile (Android masks it to a circle); emoji inside the maskable safe zone.
    W = 192 * S
    bg = Image.new('RGBA', (W, W), (15, 16, 24, 255))  # app header colour #0f1018
    glow = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    r = 64 * S
    g.ellipse([W // 2 - r, W // 2 - r, W // 2 + r, W // 2 + r], fill=ring + (110,))
    glow = glow.filter(ImageFilter.GaussianBlur(26 * S))
    im = Image.alpha_composite(bg, glow)
    font = ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf', 109)  # the only size this font has
    e = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
    ImageDraw.Draw(e).text((80, 80), emoji, font=font, embedded_color=True, anchor='mm')
    e = e.crop(e.getbbox())
    side = 92 * S  # ~48% of the tile: well inside the 80% safe circle
    k = side / max(e.size)
    e = e.resize((round(e.width * k), round(e.height * k)), Image.LANCZOS)
    im.alpha_composite(e, ((W - e.width) // 2, (W - e.height) // 2))
    im.convert('RGB').resize((192, 192), Image.LANCZOS).save(f'{out}/shortcut-{name}.png', optimize=True)

badge()
shortcut('map', '\U0001F4CD', (255, 77, 109))       # 📍 accent #ff4d6d, the Map tab's icon
shortcut('ghost', '\U0001F47B', (100, 255, 218))    # 👻 ghost #64ffda
shortcut('chats', '\U0001F4AC', (77, 121, 255))     # 💬 the Inbox tab's icon
