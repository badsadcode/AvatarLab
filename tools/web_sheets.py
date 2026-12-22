"""Lay the thumbnails of each kind out on one sheet for the browser build. Usage: web_sheets.py <thumbs dir> <out dir>. Needs Pillow."""
import json, os, sys
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); index = {}
for kind in sorted(os.listdir(src)):
    names = sorted(os.listdir(os.path.join(src, kind))); ims = [Image.open(os.path.join(src, kind, n)).convert('RGBA') for n in names]
    w, h, cols = max(i.width for i in ims), max(i.height for i in ims), 12
    sheet = Image.new('RGBA', (w * cols, h * -(-len(ims) // cols)))
    for k, i in enumerate(ims): sheet.paste(i, (k % cols * w, k // cols * h))
    sheet.save(os.path.join(out, kind + '.webp'), quality=88, method=4)
    index[kind] = {'cols': cols, 'w': w, 'h': h, 'items': [[n[:-5], i.width, i.height] for n, i in zip(names, ims)]}
json.dump(index, open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':'))
