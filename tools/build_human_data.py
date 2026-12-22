#!/usr/bin/env python3
"""Compile the CC0 MakeHuman/MPFB2 source data into AvatarLab's runtime pack.

Input : a directory holding mpfb2 data (3dobjs, rigs, targets, mesh_metadata), e.g. the
        `anny/data/mpfb2` folder of the `anny` wheel on PyPI (CC0, see its LICENSE.md).
Output: public/data/human.json (index) + public/data/human.bin.gz (typed arrays, little endian)

Only adult targets are packed, and genital geometry/targets are dropped on purpose.
Usage : python tools/build_human_data.py <mpfb2-dir> public/data
"""
import gzip, json, os, re, sys, glob
import numpy as np
import bpy

src, out = sys.argv[1], sys.argv[2]

# ---- base mesh ------------------------------------------------------------------------------
pos, uv, faces = [], [], {}
group = None
for line in open(f"{src}/3dobjs/base.obj"):
    p = line.split()
    if not p: continue
    if p[0] == "v": pos.append([float(x) for x in p[1:4]])
    elif p[0] == "vt": uv.append([float(x) for x in p[1:3]])
    elif p[0] == "g": group = p[1]
    elif p[0] == "f" and not group.startswith("joint"):
        faces.setdefault(group, []).append([tuple(int(i) - 1 for i in c.split("/")[:2]) for c in p[1:]])
pos = np.array(pos, np.float32)
NV = len(pos)

arrays, index = [], {}
offset = 0
def put(name, arr):
    global offset
    raw = arr.tobytes()
    pad = (-len(raw)) % 4
    index[name] = {"off": offset, "len": int(arr.size), "type": str(arr.dtype)}
    arrays.append(raw + b"\0" * pad); offset += len(raw) + pad

put("positions", pos)
MESHES = {"body": ["body"], "tights": ["helper-tights"], "skirt": ["helper-skirt"], "hair": ["helper-hair"],
          "teeth": ["helper-upper-teeth", "helper-lower-teeth"], "tongue": ["helper-tongue"],
          "lashes": ["helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2"],
          "eyes": ["helper-l-eye", "helper-r-eye"]}
for name, groups in MESHES.items():
    lut, vi, uvs, quads = {}, [], [], []
    for g in groups:
        for f in faces[g]:
            q = []
            for c in f:
                if c not in lut:
                    lut[c] = len(vi); vi.append(c[0]); uvs.append(uv[c[1]])
                q.append(lut[c])
            quads.append(q)
    put(f"{name}.src", np.array(vi, np.uint16)); put(f"{name}.uv", np.array(uvs, np.float32)); put(f"{name}.quads", np.array(quads, np.uint16))

# ---- skeleton + weights ---------------------------------------------------------------------
rig = json.load(open(f"{src}/rigs/standard/rig.game_engine.json")); rig = rig.get("bones", rig)
gw = json.load(open(f"{src}/rigs/standard/weights.game_engine.json"))["weights"]
drig = json.load(open(f"{src}/rigs/standard/rig.default.json")); drig = drig.get("bones", drig)
dw = json.load(open(f"{src}/rigs/standard/weights.default.json"))["weights"]
groups = json.load(open(f"{src}/mesh_metadata/basemesh_vertex_groups.json"))
def expand(rs): return [i for a, b in rs for i in range(a, b + 1)]

order = []
def visit(n):
    order.append(n)
    for c in sorted(k for k, b in rig.items() if b.get("parent") == n): visit(c)
visit("Root")
names = ["root" if n == "Root" else n for n in order]
bones = []
for n in order:
    b = rig[n]; par = b.get("parent") or ""
    e = {"name": "root" if n == "Root" else n, "parent": names[order.index(par)] if par else ""}
    if n != "Root":
        e["head"] = expand(groups[b["head"]["cube_name"]]); e["tail"] = expand(groups[b["tail"]["cube_name"]]) if b["tail"].get("cube_name") else None
    bones.append(e)
bones.append({"name": "jaw", "parent": "head", "head": expand(groups["joint-mouth"]) if False else expand(groups["joint-jaw"]), "tail": None})
bones.append({"name": "eye_l", "parent": "head", "head": expand(groups["joint-l-eye"]), "tail": None})
bones.append({"name": "eye_r", "parent": "head", "head": expand(groups["joint-r-eye"]), "tail": None})
bi = {b["name"]: i for i, b in enumerate(bones)}

W = np.zeros((NV, len(bones)), np.float32)
for n, lst in gw.items():
    j = bi["root" if n == "Root" else n]
    for v, w in lst: W[v, j] = w
jawset = {"jaw"}
grew = True
while grew:
    grew = False
    for k, b in drig.items():
        if b.get("parent") in jawset and k not in jawset: jawset.add(k); grew = True
jf = np.zeros(NV, np.float32); tot = np.zeros(NV, np.float32)
for n, lst in dw.items():
    for v, w in lst:
        tot[v] += w
        if n in jawset: jf[v] += w
jf = np.where(tot > 0, jf / np.maximum(tot, 1e-6), 0)
def rng(g): return expand(groups[g])
jf[rng("helper-lower-teeth")] = 1; jf[rng("helper-tongue")] = 1; jf[rng("helper-upper-teeth")] = 0
for g in ["helper-lower-teeth", "helper-upper-teeth", "helper-tongue", "helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2", "helper-hair"]:
    ids = rng(g); W[ids] = 0; W[ids, bi["head"]] = 1
W[:, bi["jaw"]] = W[:, bi["head"]] * jf; W[:, bi["head"]] *= 1 - jf
for s in "lr":
    ids = rng(f"helper-{s}-eye"); W[ids] = 0; W[ids, bi[f"eye_{s}"]] = 1
W[W.sum(1) == 0, bi["root"]] = 1
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True); top[tw == 0] = 0
put("skinIndex", top.astype(np.uint8)); put("skinWeight", tw.astype(np.float32))

# ---- ambient occlusion on the neutral mesh (needs `pip install bpy` for its BVH) --------------
from mathutils.bvhtree import BVHTree
from mathutils import Vector
occ = [tuple(c[0] for c in f) for g in ["body", "helper-l-eye", "helper-r-eye"] for f in faces[g]]
bvh = BVHTree.FromPolygons([tuple(map(float, p)) for p in pos], occ)
nrm = np.zeros_like(pos)
for f in faces["body"]:
    a, b, c, d = (pos[x[0]] for x in f); n = np.cross(c - a, d - b)
    for x in f: nrm[x[0]] += n
nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
R = 48; gr = (1 + 5 ** .5) / 2; ao = np.ones(NV, np.float32)
dirs = np.array([[np.sqrt(1 - ((i + .5) / R)) * np.cos(6.28318 * i / gr), np.sqrt(1 - ((i + .5) / R)) * np.sin(6.28318 * i / gr), np.sqrt((i + .5) / R)] for i in range(R)])
for v in range(13380):
    n = nrm[v]; t = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); t /= np.linalg.norm(t); b = np.cross(n, t)
    o = Vector(pos[v] + n * .006); hit = 0.
    for d in dirs @ np.array([t, b, n]):
        h = bvh.ray_cast(o, Vector(d), 1.6)
        if h[0] is not None: hit += 1 - (h[3] / 1.6) ** .5 * .75
    ao[v] = 1 - hit / R
put("ao", ao)

# ---- morph targets --------------------------------------------------------------------------
def load(path):
    acc = {}
    with gzip.open(path, "rt") as f:
        for l in f:
            if l.startswith("#") or not l.strip(): continue
            i, x, y, z = l.split()[:4]; acc[int(i)] = (float(x), float(y), float(z))
    return acc
targets = {}
def add(name, acc):
    ids = np.array(sorted(acc), np.uint16); d = np.array([acc[i] for i in ids], np.float32).reshape(-1, 3)
    keep = np.abs(d).max(1) > 6e-4 if len(d) else np.zeros(0, bool)
    ids, d = ids[keep], d[keep]
    if len(ids) == 0: return
    q = np.clip(np.round(d * 1000), -32767, 32767).astype(np.int16)
    put(f"t:{name}:i", ids); put(f"t:{name}:d", q); targets[name] = len(ids)
SKIP = re.compile(r"baby|child")
for d in ["arms","breast","buttocks","cheek","chin","ears","eyebrows","eyes","feet","forehead","hands","head","hip","legs","macrodetails","macrodetails/height","macrodetails/proportions","mouth","neck","nose","stomach","torso"]:
    for p in sorted(glob.glob(f"{src}/targets/{d}/*.target.gz")):
        n = os.path.basename(p)[:-10]
        if SKIP.search(n): continue
        if d == "breast" and n.startswith("female") and not n.endswith("averagefirmness"): continue
        add(n, load(p))
races = ["african", "asian", "caucasian"]
for p in sorted(glob.glob(f"{src}/targets/expression/units/caucasian/*.target.gz")):
    n = os.path.basename(p)[:-10]; acc = {}
    for r in races:
        for i, v in load(f"{src}/targets/expression/units/{r}/{n}.target.gz").items():
            o = acc.get(i, (0, 0, 0)); acc[i] = tuple(o[k] + v[k] / 3 for k in range(3))
    add("expr-" + n, acc)

json.dump({"vertexCount": NV, "arrays": index, "bones": bones, "targets": targets,
           "cubes": {k: expand(v) for k, v in groups.items() if k.startswith("joint-")}}, open(f"{out}/human.json", "w"), separators=(",", ":"))
blob = b"".join(arrays)
with open(f"{out}/human.bin.gz", "wb") as fh:
    with gzip.GzipFile(fileobj=fh, mode="wb", compresslevel=9, mtime=0) as f: f.write(blob)
print(f"{NV} verts, {len(bones)} bones, {len(targets)} targets, raw {len(blob)/1e6:.1f} MB")
