# Make transparent-background bird cutouts that remove only the background.
#
# Rules:
#   1. The bird is never cut: its BiRefNet mask (rembg "birefnet-general") is a floor
#      for the final alpha.
#   2. The foreground is never cut: a depth map (Depth Anything V2 small, ONNX) marks
#      everything at the bird's depth or nearer. Kept whole, up to the photo's edge:
#      the in-focus perch, rock or ground that touches the bird, and anything nearer
#      than the bird that crosses or touches it even when it is out of focus (a branch
#      in front of the tail). Thin out-of-focus continuations of the perch fade out.
#   3. Only the background is removed: what is behind the bird's back, plus blurry
#      leaves that touch only the perch and not the bird.
#   4. Edges come from alpha matting (pymatting, closed-form) in a thin band around the
#      kept shape, plus colour decontamination, so feathers and bark keep their real
#      outline and no background halo is left. Kept foreground fades out softly where
#      the photo itself ends.
#
# Setup:
#   pip install "rembg[cpu]" pillow opencv-contrib-python-headless pymatting
#   curl -LO https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx
# Usage:
#   python tools/make_cutouts.py <folder of large.jpg photos named TAXONID.jpg> img/birds [taxon ids...]
#   env DEPTH_MODEL=path/to/depth_anything_v2_vits.onnx (default: ./depth_anything_v2_vits.onnx)
#   env MASKS=folder   cache BiRefNet masks there as TAXONID.png (reused when present)
#   env BIRD_ONLY=id,id,...   cut these to the bird alone (flying birds, birds in water,
#                             photos with a watermark next to the bird)
#   env CLEAR='id:x0,y0,x1,y1;...'  clear boxes (fractions of the photo) of all but the bird (watermarks)
#   env FORCE=1        overwrite existing outputs
# BiRefNet needs ~14 GB RAM with many threads; OMP_NUM_THREADS=2 keeps it lower. If it
# runs out of memory, run one process per photo.
# Only use CC0 / CC BY / CC BY-SA / CC BY-NC / CC BY-NC-SA photos: ND licenses forbid adaptations.
# Check every result by eye. Per-photo overrides picked by eye live in tools/cutout_overrides.sh.
import sys, os
import numpy as np, cv2, onnxruntime as ort
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
ids = sys.argv[3:] or None
masks = os.environ.get('MASKS')
bird_only = set(filter(None, os.environ.get('BIRD_ONLY', '').split(',')))
# CLEAR="id:x0,y0,x1,y1;id:..." boxes (fractions of the photo) to clear of everything but the bird, e.g. a watermark
clear = {}
for item in filter(None, os.environ.get('CLEAR', '').split(';')):
    k, v = item.split(':'); clear.setdefault(k, []).append([float(t) for t in v.split(',')])
so = ort.SessionOptions(); so.intra_op_num_threads = int(os.environ.get('OMP_NUM_THREADS', 2))
depth_sess = ort.InferenceSession(os.environ.get('DEPTH_MODEL', 'depth_anything_v2_vits.onnx'), so)
_bird_sess = None


def bird_mask(i, rgb):
    global _bird_sess
    cache = masks and os.path.join(masks, i + '.png')
    if cache and os.path.exists(cache):
        return np.array(Image.open(cache).convert('L'))
    from rembg import remove, new_session
    _bird_sess = _bird_sess or new_session('birefnet-general')
    m = remove(Image.fromarray(rgb), session=_bird_sess, only_mask=True)
    if cache: m.save(cache)
    return np.array(m)


def depth(rgb):
    h, w = rgb.shape[:2]
    x = cv2.resize(rgb, (518, 518), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    d = depth_sess.run(None, {depth_sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    d = cv2.resize(d, (w, h), interpolation=cv2.INTER_CUBIC)
    return (d - d.min()) / (d.max() - d.min() + 1e-6)   # 1 = near


def disk(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def touching(mask, seed):
    """Connected parts of mask that touch seed."""
    n, lab = cv2.connectedComponents(mask.astype(np.uint8))
    hit = np.unique(lab[seed & mask.astype(bool)])
    return np.isin(lab, hit[hit > 0])


def make(i, rgb, only_bird=False):
    from pymatting import estimate_alpha_cf, estimate_foreground_ml
    h, w = rgb.shape[:2]
    bird = bird_mask(i, rgb).astype(np.float32) / 255
    B = bird > 0.5
    if B.sum() < 100: return None
    B = touching(B, B & (bird > 0.9)) | (bird > 0.9)            # drop stray specks
    ys, xs = np.where(B); size = max(np.ptp(xs), np.ptp(ys))

    keep = B.copy(); soft = None
    if not only_bird:
        D = depth(rgb)
        db = np.percentile(D[B], 10)                             # back of the bird
        grow = lambda k: cv2.dilate(B.astype(np.uint8), disk(max(3, int(k * size)))).astype(bool)
        far, ring = ~grow(.5), grow(.25) & ~B
        bg = np.percentile(D[far], 50) if far.sum() > 100 else np.percentile(D[~B], 10) if (~B).sum() > 100 else 0
        if ring.sum() > 100: bg = min(bg, np.percentile(D[ring], 20))
        thr = db - 0.25 * max(db - bg, 0.04)                     # just behind the bird's back
        near = D >= thr
        near = cv2.morphologyEx(near.astype(np.uint8), cv2.MORPH_OPEN, disk(1)).astype(bool)
        # sharpness, relative to the bird
        S = cv2.GaussianBlur(np.abs(cv2.Laplacian(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32), cv2.CV_32F, ksize=3)), (0, 0), 6)
        sharp = S >= 0.35 * np.median(S[B])
        # a) the perch and anything in focus at the bird's plane or nearer that touches the bird
        keep = touching((near & sharp) | B, B) | B
        # b) out-of-focus things nearer than the bird that cross or touch the bird
        #    (a branch in front of the tail): kept whole, never sliced
        blur = near & ~keep
        touch = cv2.dilate(B.astype(np.uint8), disk(max(2, int(.01 * size)))).astype(bool)
        keep |= touching(blur, touch)
        # c) thin out-of-focus continuations of the kept perch fade out instead of ending in a hard cut
        dist = cv2.distanceTransform((~keep).astype(np.uint8), cv2.DIST_L2, 5)
        wide = cv2.morphologyEx(blur.astype(np.uint8), cv2.MORPH_OPEN, disk(max(2, int(.05 * size)))).astype(bool)
        thin = blur & ~cv2.dilate(wide.astype(np.uint8), disk(2)).astype(bool)   # twigs, not leaves
        cont = touching(thin & (dist < .3 * size), cv2.dilate(keep.astype(np.uint8), disk(2)).astype(bool)) & ~keep
        soft = np.where(cont, np.clip(1 - dist / (.3 * size), 0, 1), 0)
        # fill pinholes inside the subject (never inside the background)
        inv = (~keep).astype(np.uint8)
        n, lab = cv2.connectedComponents(inv)
        border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        small = np.bincount(lab.ravel()) < 0.002 * h * w
        fill = (lab > 0) & ~np.isin(lab, border) & small[lab]
        keep |= fill

    # trimap: sure foreground inside, sure background outside, a thin band to matte
    r = max(2, int(0.006 * max(h, w)))
    sure_fg = cv2.erode(keep.astype(np.uint8), disk(r)).astype(bool) | (bird > 0.97)
    sure_bg = ~cv2.dilate(keep.astype(np.uint8), disk(r)).astype(bool) & (bird < 0.03)
    tri = np.full((h, w), 0.5); tri[sure_fg] = 1; tri[sure_bg] = 0
    img = rgb.astype(np.float64) / 255
    a = estimate_alpha_cf(img, tri, laplacian_kwargs={'epsilon': 1e-6}, cg_kwargs={'maxiter': 2000})
    a = np.clip(a, 0, 1)
    a = np.maximum(a, bird)                                    # the bird is never cut
    a[sure_bg] = 0
    a[sure_fg] = 1
    if soft is not None: a = np.maximum(a, soft)
    fg = estimate_foreground_ml(img, a)                        # remove background colour from the edges
    # kept foreground fades out where the photo ends (not the bird)
    edge = min(h, w) * 0.04
    yy, xx = np.mgrid[0:h, 0:w]
    ramp = np.clip(np.minimum.reduce([yy, xx, h - 1 - yy, w - 1 - xx]) / edge, 0, 1)
    for x0, y0, x1, y1 in clear.get(i, []):                   # cleared boxes, faded at their edge
        box = np.ones((h, w), np.uint8); box[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = 0
        ramp = np.minimum(ramp, np.clip(cv2.distanceTransform(box, cv2.DIST_L2, 5) / edge, 0, 1))
    a = np.maximum(bird, a * ramp)
    out = np.dstack([np.clip(fg * 255, 0, 255).astype(np.uint8), (a * 255).astype(np.uint8)])
    return Image.fromarray(out)


if __name__ == '__main__':
    for f in sorted(os.listdir(src)):
        i = f.split('.')[0]
        if ids and i not in ids: continue
        out = os.path.join(dst, i + '.webp')
        if os.path.exists(out) and not os.environ.get('FORCE'): continue
        cut = make(i, np.array(Image.open(os.path.join(src, f)).convert('RGB')), i in bird_only)
        if cut is None: print(i, 'no bird found'); continue
        bb = cut.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
        if bb:
            pad = 8
            bb = (max(0, bb[0] - pad), max(0, bb[1] - pad), min(cut.width, bb[2] + pad), min(cut.height, bb[3] + pad))
            cut = cut.crop(bb)
        cut.thumbnail((900, 900))
        cut.save(out, 'WEBP', quality=82, method=6)
        print(i, cut.size, flush=True)
