from PIL import Image, ImageFilter
import numpy as np
import os
os.makedirs('outputs', exist_ok=True)

src = 'uploads/1y82pr1-neon-forge-floor.png'
a = np.array(Image.open(src).convert('RGBA')).astype(np.float64)
alpha = a[:, :, 3]
cols = np.where(alpha.max(axis=0) > 0)[0]
rows = np.where(alpha.max(axis=1) > 0)[0]
crop = a[rows.min():rows.max()+1, cols.min():cols.max()+1]
H, W = crop.shape[:2]
rgb = crop[:, :, :3]

# --- seam fix: hard wrap, then blur ONLY a thin band around the wrap line ---
out = rgb.copy()
B = 40
# enforce identical pixels at the wrap line
wrap = (out[0] + out[H-1]) / 2.0
out[0] = wrap
out[H-1] = wrap
tmp = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB').filter(
    ImageFilter.GaussianBlur(radius=9))
blurred = np.array(tmp).astype(np.float64)
# only apply the blur inside the seam band, fading out with distance
dist = np.minimum(np.arange(H), np.arange(H)[::-1])
w = np.clip(1.0 - dist / float(B), 0, 1)[:, None, None]
out = blurred * w + out * (1 - w)
# force wrap equality again after the blur
avg = (out[0] + out[H-1]) / 2.0
out[0] = avg
out[H-1] = avg
print('seam diff after blend:', round(float(np.abs(out[0]-out[H-1]).mean()), 3))

rgb8 = np.clip(out, 0, 255).astype(np.uint8)

# --- light mask: the cyan neon lines, as a separate additive layer ---
r, g, b = [rgb8[:, :, i].astype(np.float64) for i in range(3)]
mx = np.maximum(np.maximum(r, g), b)
mn = np.minimum(np.minimum(r, g), b)
sat = (mx - mn) / np.maximum(mx, 1e-6)
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
glow = np.clip((lum - 80.0) / 110.0, 0, 1) ** 1.5 * np.clip(sat * 3.2, 0, 1)
mask = np.clip(glow * 255.0, 0, 255).astype(np.uint8)
print('mask: fraction above 20 =', round(float((mask > 20).mean()) * 100, 2), '%')
print('mask brightest', int(mask.max()))

alpha8 = crop[:, :, 3].astype(np.uint8)
Image.fromarray(np.dstack([rgb8, alpha8]), 'RGBA').save('outputs/neon-forge-floor.png')
Image.fromarray(np.dstack([rgb8, mask]), 'RGBA').save('outputs/neon-forge-floor-light.png')
print('saved 720x1152 floor + light mask')
print('mean RGB', rgb8.reshape(-1,3).mean(axis=0).round(1),
      '| mean sat', round(float((rgb8.max(axis=2).astype(int)-rgb8.min(axis=2).astype(int)).mean()),1))
