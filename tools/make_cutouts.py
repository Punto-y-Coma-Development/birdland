# Make transparent-background bird cutouts that keep the perch.
#
# The bird comes from BiRefNet (rembg "birefnet-general"). Then a depth map
# (Depth Anything V2 small, ONNX) finds everything in the same plane as the bird
# or in front of it: the branch, post or rock it holds or stands on, and branches
# that cross in front of it. Those parts are kept when they are in focus and touch
# the bird; the out-of-focus background is removed. Kept perches fade out about
# half a bird-width away from the bird.
#
# Setup:
#   pip install "rembg[cpu]" pillow opencv-contrib-python-headless
#   curl -LO https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx
# Usage:
#   python tools/make_cutouts.py <folder of large.jpg photos named TAXONID.jpg> img/birds [taxon ids...]
#   env DEPTH_MODEL=path/to/depth_anything_v2_vits.onnx (default: ./depth_anything_v2_vits.onnx)
# BiRefNet needs ~14 GB RAM with many threads; OMP_NUM_THREADS=2 keeps it lower.
# Only use CC0 / CC BY / CC BY-SA / CC BY-NC / CC BY-NC-SA photos: ND licenses forbid adaptations.
# Check every result by eye; drop bad cuts (they fall back to the normal photo in the grid).
import sys, os
import numpy as np, cv2, onnxruntime as ort
from PIL import Image
from rembg import remove, new_session

src, dst = sys.argv[1], sys.argv[2]
ids = sys.argv[3:] or None
so = ort.SessionOptions(); so.intra_op_num_threads = int(os.environ.get('OMP_NUM_THREADS', 2))
depth_sess = ort.InferenceSession(os.environ.get('DEPTH_MODEL', 'depth_anything_v2_vits.onnx'), so)
bird_sess = new_session('birefnet-general')

def depth(rgb):
    h, w = rgb.shape[:2]
    x = cv2.resize(rgb, (518, 518), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    d = depth_sess.run(None, {depth_sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    d = cv2.resize(d, (w, h), interpolation=cv2.INTER_CUBIC)
    return (d - d.min()) / (d.max() - d.min() + 1e-6)   # 1 = near

def cutout(rgb):
    h, w = rgb.shape[:2]
    bird = np.array(remove(Image.fromarray(rgb), session=bird_sess, only_mask=True)).astype(np.float32) / 255
    B = bird > 0.5
    if B.sum() < 100: return None
    D = depth(rgb)
    db = np.percentile(D[B], 15)                       # back side of the bird
    tol = max(0.04, 0.6 * (np.percentile(D[B], 90) - np.percentile(D[B], 10)))
    near = D >= db - tol                               # same plane or in front
    S = cv2.GaussianBlur(np.abs(cv2.Laplacian(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32), cv2.CV_32F, ksize=3)), (0, 0), 6)
    focus = S >= 0.35 * np.median(S[B])                # in focus like the bird
    ys, xs = np.where(B); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); bw, bh = x1 - x0, y1 - y0
    box = np.zeros((h, w), np.uint8)
    box[max(0, y0 - int(.15 * bh)):min(h, y1 + int(.45 * bh)), max(0, x0 - int(.45 * bw)):min(w, x1 + int(.45 * bw))] = 1
    cand = ((near & focus) | B) & box.astype(bool)
    cand = cv2.morphologyEx(cand.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab = cv2.connectedComponents(cand | B.astype(np.uint8))
    keep = np.isin(lab, np.unique(lab[B])) & (lab > 0) & ~B   # only parts touching the bird
    g = cv2.ximgproc.guidedFilter(rgb.astype(np.float32) / 255, keep.astype(np.float32), 4, 1e-3)
    g = np.clip((g - 0.15) / 0.7, 0, 1)
    ramp = np.clip(cv2.distanceTransform(box, cv2.DIST_L2, 5) / (0.10 * max(bw, bh)), 0, 1)
    alpha = np.maximum(bird, g * ramp)
    n, lab = cv2.connectedComponents((alpha > 0.3).astype(np.uint8))
    ok = cv2.dilate((np.isin(lab, np.unique(lab[B])) & (lab > 0)).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    alpha = np.where(ok, alpha, 0)
    return Image.fromarray(np.dstack([rgb, (alpha * 255).astype(np.uint8)]))

for f in sorted(os.listdir(src)):
    i = f.split('.')[0]
    if ids and i not in ids: continue
    out = os.path.join(dst, i + '.webp')
    if os.path.exists(out): continue
    cut = cutout(np.array(Image.open(os.path.join(src, f)).convert('RGB')))
    if cut is None: print(i, 'no bird found'); continue
    bb = cut.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
    if bb:
        pad = 8
        bb = (max(0, bb[0] - pad), max(0, bb[1] - pad), min(cut.width, bb[2] + pad), min(cut.height, bb[3] + pad))
        cut = cut.crop(bb)
    cut.thumbnail((900, 900))
    cut.save(out, 'WEBP', quality=82, method=6)
    print(i, cut.size, flush=True)
