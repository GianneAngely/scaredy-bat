# One-off: app icons from the Flow-made Pip art (assets/art/pip_happy.png) on a solid background.
# Writes native/icon.png (1024), icons/icon.ico, icons/icon.icns, and Android launcher + splash images.
# Run: python3 -I native/make-icons.py   (needs Pillow; outputs are kept, build-all.sh does not rerun it)
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'assets', 'art', 'pip_happy.png')
BG = (255, 227, 163, 255)  # warm firefly cream
pip = Image.open(SRC).convert('RGBA')

def tile(size, frac, bg=BG):
    im = Image.new('RGBA', (size, size), bg)
    w = int(size * frac); h = int(pip.height * w / pip.width)
    p = pip.resize((w, h), Image.LANCZOS)
    im.alpha_composite(p, ((size - w) // 2, (size - h) // 2 + size // 40))
    return im

def canvas(w, h, frac):
    im = Image.new('RGBA', (w, h), BG)
    pw = int(min(w, h) * frac); ph = int(pip.height * pw / pip.width)
    im.alpha_composite(pip.resize((pw, ph), Image.LANCZOS), ((w - pw) // 2, (h - ph) // 2))
    return im.convert('RGB')

big = tile(1024, 0.80)
big.save(os.path.join(HERE, 'icon.png'))
big.save(os.path.join(HERE, 'icons', 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
big.save(os.path.join(HERE, 'icons', 'icon.icns'))

res = os.path.join(HERE, 'android', 'app', 'src', 'main', 'res')
if not os.path.isdir(res): sys.exit('android/ missing: only desktop icons written')
dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, s in dens.items():
    out = os.path.join(res, 'mipmap-' + d); os.makedirs(out, exist_ok=True)
    legacy = tile(int(48 * s), 0.80)
    legacy.save(os.path.join(out, 'ic_launcher.png'))
    m = Image.new('L', legacy.size, 0)
    from PIL import ImageDraw
    ImageDraw.Draw(m).ellipse((0, 0, legacy.size[0] - 1, legacy.size[1] - 1), fill=255)
    rnd = Image.new('RGBA', legacy.size, (0, 0, 0, 0)); rnd.paste(legacy, (0, 0), m)
    rnd.save(os.path.join(out, 'ic_launcher_round.png'))
    # adaptive foreground: 108dp canvas, art inside the 66dp safe zone
    tile(int(108 * s), 0.56, bg=(0, 0, 0, 0)).save(os.path.join(out, 'ic_launcher_foreground.png'))
for d, s in dens.items():
    for orient, (w, h) in (('land', (480, 320)), ('port', (320, 480))):
        out = os.path.join(res, 'drawable-%s-%s' % (orient, d)); os.makedirs(out, exist_ok=True)
        canvas(int(w * s), int(h * s), 0.45).save(os.path.join(out, 'splash.png'))
canvas(480, 320, 0.45).save(os.path.join(res, 'drawable', 'splash.png'))
print('icons written')
