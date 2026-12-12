# Make transparent-background bird cutouts.
# Usage: pip install "rembg[cpu]" pillow
#        python tools/make_cutouts.py isnet-general-use <folder of large.jpg photos named TAXONID.jpg> img/birds [taxon ids...]
# Only use CC0 / CC BY / CC BY-SA / CC BY-NC / CC BY-NC-SA photos: ND licenses forbid adaptations.
# Check every result by eye; drop bad cuts (they fall back to the normal photo in the grid).
import sys, os, json
from rembg import remove, new_session
from PIL import Image
model, src, dst = sys.argv[1], sys.argv[2], sys.argv[3]
ids = sys.argv[4:] or None
sess = new_session(model)
files = sorted(os.listdir(src))
for f in files:
    i = f.split('.')[0]
    if ids and i not in ids: continue
    out = os.path.join(dst, i + '.webp')
    if os.path.exists(out): continue
    im = Image.open(os.path.join(src, f)).convert('RGB')
    cut = remove(im, session=sess, post_process_mask=True)
    bb = cut.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
    if bb:
        pad = 8
        bb = (max(0,bb[0]-pad), max(0,bb[1]-pad), min(cut.width,bb[2]+pad), min(cut.height,bb[3]+pad))
        cut = cut.crop(bb)
    cut.thumbnail((900, 900))
    cut.save(out, 'WEBP', quality=82, method=6)
    print(i, cut.size, flush=True)
