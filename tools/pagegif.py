"""Frames to a GIF small enough for an itch.io page (3 MB). A pixel keeps its last colour until it has really changed, so
the soft light round Pip does not rewrite the whole cave in every frame; then the first of these settings that fits wins.
python3 tools/pagegif.py <folder of NNN.png> <out.gif> <frames per second>"""
import glob, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

src, out, fps = sys.argv[1:4]
LADDER = [(1380, 200, 30), (1380, 160, 60), (1380, 128, 90), (1200, 128, 90), (1100, 112, 110), (1000, 96, 130), (920, 80, 160)]
HOLD = 7
frames = [Image.open(f).convert("RGB") for f in sorted(glob.glob(os.path.join(src, "*.png")))]
for width, colours, lossy in LADDER:
    with tempfile.TemporaryDirectory() as tmp:
        held = None
        for k, im in enumerate(frames):
            a = np.asarray(im.resize((width, round(im.height * width / im.width)), Image.LANCZOS) if width != im.width else im).astype(np.int16)
            held = a.copy() if held is None else np.where((np.abs(a - held).max(2) > HOLD)[..., None], a, held)
            Image.fromarray(held.astype(np.uint8)).save(f"{tmp}/{k:03d}.png", compress_level=1)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", fps, "-i", f"{tmp}/%03d.png", "-filter_complex",
                        f"split[a][b];[a]palettegen=max_colors={colours}:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", "-loop", "0", out], check=True)
    subprocess.run(["gifsicle", "-b", "-O3", f"--lossy={lossy}", "--no-warnings", out], check=True)
    size = os.path.getsize(out)
    print(os.path.basename(out), len(frames), "frames", width, colours, lossy, f"{size / 1e6:.2f} MB", flush=True)
    if size < 2.95e6: break
