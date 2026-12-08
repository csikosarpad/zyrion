from PIL import Image, ImageFilter
import numpy as np, json

atlas = Image.open('outputs/neon-forge-fleet.png').convert('RGBA')
meta = json.load(open('outputs/neon-forge-fleet.json'))
A = np.array(atlas)

# city-light model: glow is measured per frame, so hull hue never biases it
gain = {'scout':1.0,'fighter':1.0,'heavy':1.0,'turret_head':1.0,
        'bomber':1.15,'neon_forge_boss':1.4}

lights = {}
for name, f in meta['frames'].items():
    r = f['frame']
    sub = A[r['y']:r['y']+r['h'], r['x']:r['x']+r['w']].astype(np.float64)
    rgb, al = sub[:, :, :3], sub[:, :, 3]
    r_, g_, b_ = [rgb[:, :, i] for i in range(3)]
    mx = np.maximum(np.maximum(r_, g_), b_)
    mn = np.minimum(np.minimum(r_, g_), b_)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    lum = 0.2126*r_ + 0.7152*g_ + 0.0722*b_

    # --- per-frame adaptive threshold: the brightest 18th percentile of the
    #     opaque pixels counts as source light, so every craft gets a real layer
    op = al > 8
    if op.sum() == 0:
        lights[name+'_light'] = Image.new('RGBA', (sub.shape[1], sub.shape[0]))
        continue
    lv = lum[op]
    hi = np.percentile(lv, 82)
    # colourfulness gate: keeps grey metal out, keeps the neon in
    gate = np.clip(sat * 3.0, 0, 1)
    glow = np.clip((lum - hi * 0.72) / max(hi * 0.45, 1.0), 0, 1) ** 1.3 * gate
    glow = np.clip(glow * gain[name], 0, 1)
    # keep only the connected-ish bright streaks: a light blur then re-threshold
    bl = np.array(Image.fromarray((glow*255).astype(np.uint8), 'L')
                  .filter(ImageFilter.GaussianBlur(1.1))).astype(np.float64)/255.0
    glow = np.clip(bl * 1.25, 0, 1) * (glow > 0.08)
    # final soft edge for the additive pass
    glow = np.array(Image.fromarray((glow*255).astype(np.uint8), 'L')
                    .filter(ImageFilter.GaussianBlur(0.8))).astype(np.float64)/255.0
    glow[al <= 8] = 0.0
    out = np.dstack([rgb, np.clip(glow*255, 0, 255).astype(np.uint8)])
    lights[name+'_light'] = Image.fromarray(out.astype(np.uint8), 'RGBA')

rows = [['scout','fighter','heavy','turret_head'], ['bomber','neon_forge_boss']]
MAXW, PAD = 1024, 14
y = 0; layout = {}
for row in rows:
    x = PAD; h = 0
    for nm in row:
        p = lights[nm+'_light']
        layout[nm+'_light'] = (x, y+PAD)
        x += p.width + 2*PAD
        h = max(h, p.height + 2*PAD)
    y += h
atlas_w, atlas_h = MAXW, y
light_atlas = Image.new('RGBA', (atlas_w, atlas_h), (0,0,0,0))
frames = {}
for nm in ['scout','fighter','heavy','turret_head','bomber','neon_forge_boss']:
    key = nm+'_light'
    p = lights[key]
    x, yy = layout[key]
    light_atlas.paste(p, (x, yy), p)
    base = meta['frames'][nm]
    frames[key] = {
        'frame': {'x': x, 'y': yy, 'w': p.width, 'h': p.height},
        'rotated': False, 'trimmed': True,
        'sourceSize': dict(base['sourceSize']),
        'spriteSourceSize': dict(base['spriteSourceSize']),
    }
light_atlas.save('outputs/neon-forge-fleet-light.png')
json.dump({'frames': frames,
           'meta': {'app':'Zyrion local sprite preparation','image':'neon-forge-fleet-light.png',
                    'format':'RGBA8888','size':{'w':atlas_w,'h':atlas_h},'scale':'1'}},
          open('outputs/neon-forge-fleet-light.json','w'), indent=2, ensure_ascii=False)
print('light atlas', atlas_w, 'x', atlas_h, '=', round(atlas_w*atlas_h/1048576,2), 'MiB  (limit 2048)')
arr = np.array(light_atlas)
for key, f in frames.items():
    r = f['frame']
    sub = arr[r['y']:r['y']+r['h'], r['x']:r['x']+r['w']]
    al = sub[:,:,3]
    print(f'{key:22s} {r["w"]:3d}x{r["h"]:3d}  lit {float((al>20).mean())*100:5.1f}%  max {int(al.max())}  mean>20 {float(al[al>20].mean()) if (al>20).any() else 0:5.1f}')
